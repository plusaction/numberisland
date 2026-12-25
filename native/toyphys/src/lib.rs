//! Decorative physics for 숫자섬 탐험대, on top of Rapier (D94): gems, candy, pebbles and water drops that fall,
//! bounce, roll, pile up and knock into the furniture of the scene. It never decides anything (P5): answers are
//! judged by the pure stage rules, and the page works the same when this module cannot run.
//!
//! Plain C ABI (no bindings generator): JavaScript calls the exports and reads one shared `f32` buffer.
//! Lengths are in play units (a gem is 0.12), so gravity is the usual 9.81 with a small solver length unit.

use rapier3d::prelude::*;

pub mod jelly;
pub mod water;

/// Most bodies alive at once.
const MAX: usize = 240;
/// Floats per body in the shared buffer: kind, tag, scale, x, y, z, qx, qy, qz, qw.
const STRIDE: usize = 10;
/// Seconds a body lives; it shrinks away during the last `FADE`.
const LIFE: f32 = 5.0;
const FADE: f32 = 0.6;
/// Fixed step: the same burst rolls the same way at 30 and at 120 frames a second.
const STEP: f32 = 1.0 / 60.0;
/// How far the play table lies below the diorama top.
const TABLE_DROP: f32 = 1.2;

struct Spec {
    radius: f32,
    bounce: f32,
    friction: f32,
    density: f32,
    cap: usize,
    /// Rolling resistance: balls would roll for ever without it.
    roll: f32,
}

const SPECS: [Spec; 4] = [
    Spec { radius: 0.13, bounce: 0.38, friction: 0.45, density: 2.4, cap: 70, roll: 0.6 }, // gem
    Spec { radius: 0.12, bounce: 0.6, friction: 0.4, density: 1.0, cap: 60, roll: 2.6 },   // candy
    Spec { radius: 0.1, bounce: 0.35, friction: 0.8, density: 2.6, cap: 50, roll: 5.0 },   // pebble
    Spec { radius: 0.07, bounce: 0.12, friction: 0.7, density: 1.0, cap: 60, roll: 8.0 },  // drop
];

struct Body {
    handle: RigidBodyHandle,
    kind: usize,
    tag: f32,
    age: f32,
}

pub struct World {
    pipeline: PhysicsPipeline,
    params: IntegrationParameters,
    islands: IslandManager,
    broad: BroadPhaseBvh,
    narrow: NarrowPhase,
    bodies: RigidBodySet,
    colliders: ColliderSet,
    impulse: ImpulseJointSet,
    multibody: MultibodyJointSet,
    soft: SoftBodySet,
    ccd: CCDSolver,
    live: Vec<Body>,
    ground: Vec<ColliderHandle>,
    furniture: Vec<ColliderHandle>,
    gem: SharedShape,
    ground_y: f32,
    spare: f32,
    out: Vec<f32>,
}

/// The cut gem's outline, the same proportions as `gemGeo` on the drawing side.
fn gem_shape(r: f32) -> SharedShape {
    let mut pts = Vec::with_capacity(17);
    for i in 0..8 {
        let a = i as f32 / 8.0 * core::f32::consts::TAU;
        let (s, c) = a.sin_cos();
        pts.push(Vector::new(c * r * 0.55, r * 0.42, s * r * 0.55));
        pts.push(Vector::new(c * r, r * 0.1, s * r));
    }
    pts.push(Vector::new(0.0, -r * 0.85, 0.0));
    SharedShape::convex_hull(&pts).unwrap_or_else(|| SharedShape::ball(r * 0.8))
}

impl World {
    pub fn new() -> Self {
        let mut w = World {
            pipeline: PhysicsPipeline::new(),
            params: IntegrationParameters { dt: STEP, length_unit: 0.2, ..Default::default() },
            islands: IslandManager::new(),
            broad: BroadPhaseBvh::new(),
            narrow: NarrowPhase::new(),
            bodies: RigidBodySet::new(),
            colliders: ColliderSet::new(),
            impulse: ImpulseJointSet::new(),
            multibody: MultibodyJointSet::new(),
            soft: SoftBodySet::new(),
            ccd: CCDSolver::new(),
            live: Vec::with_capacity(MAX),
            ground: Vec::new(),
            furniture: Vec::new(),
            gem: gem_shape(SPECS[0].radius),
            ground_y: 0.0,
            spare: 0.0,
            out: vec![0.0; MAX * STRIDE],
        };
        w.set_ground(0.0, 7.0);
        w
    }

    fn drop_colliders(&mut self, list: Vec<ColliderHandle>) {
        for h in list {
            self.colliders.remove(h, &mut self.islands, &mut self.bodies, &mut self.soft, true);
        }
    }

    /// A round slab with its top at `y`, and the wide play table below it.
    pub fn set_ground(&mut self, y: f32, radius: f32) {
        let old = core::mem::take(&mut self.ground);
        self.drop_colliders(old);
        self.ground_y = y;
        let half = TABLE_DROP / 2.0;
        let slab = ColliderBuilder::cylinder(half, radius).translation(Vector::new(0.0, y - half, 0.0));
        let table = ColliderBuilder::cuboid(40.0, 0.5, 40.0)
            .translation(Vector::new(0.0, y - TABLE_DROP - 0.5, 0.0));
        for c in [slab, table] {
            self.ground.push(self.colliders.insert(c.friction(0.6).restitution(0.4)));
        }
    }

    pub fn clear_furniture(&mut self) {
        let old = core::mem::take(&mut self.furniture);
        self.drop_colliders(old);
    }

    /// Something in the scene the bodies bounce off: a box, or a ball when `ball` (then `half.x` is its radius).
    pub fn add_furniture(&mut self, at: Vector, rot: Rotation, half: Vector, ball: bool) {
        let c = if ball {
            ColliderBuilder::ball(half.x)
        } else {
            ColliderBuilder::cuboid(half.x, half.y, half.z)
        };
        let pose = Pose::from_parts(at, rot);
        self.furniture.push(self.colliders.insert(c.position(pose).friction(0.5).restitution(0.4)));
    }

    fn remove(&mut self, i: usize) {
        let b = self.live.swap_remove(i);
        self.bodies.remove(
            b.handle,
            &mut self.islands,
            &mut self.colliders,
            &mut self.impulse,
            &mut self.multibody,
            &mut self.soft,
            true,
        );
    }

    pub fn spawn(&mut self, kind: usize, tag: f32, at: Vector, vel: Vector, spin: Vector) {
        let Some(spec) = SPECS.get(kind) else { return };
        let same = self.live.iter().filter(|b| b.kind == kind).count();
        if same >= spec.cap || self.live.len() >= MAX {
            // recycle the oldest, of this kind first
            let full_kind = same > 0;
            let oldest = (0..self.live.len())
                .filter(|&i| !full_kind || self.live[i].kind == kind)
                .max_by(|&a, &b| self.live[a].age.total_cmp(&self.live[b].age));
            match oldest {
                Some(i) => self.remove(i),
                None => return,
            }
        }
        let rb = RigidBodyBuilder::dynamic()
            .translation(at)
            .rotation(spin * 0.3)
            .linvel(vel)
            .angvel(spin)
            .angular_damping(spec.roll)
            .linear_damping(0.05)
            .ccd_enabled(true);
        let handle = self.bodies.insert(rb);
        let shape = if kind == 0 { self.gem.clone() } else { SharedShape::ball(spec.radius) };
        let col = ColliderBuilder::new(shape)
            .density(spec.density)
            .friction(spec.friction)
            .restitution(spec.bounce);
        self.colliders.insert_with_parent(col, handle, &mut self.bodies);
        self.live.push(Body { handle, kind, tag, age: 0.0 });
    }

    pub fn clear(&mut self) {
        while !self.live.is_empty() {
            self.remove(self.live.len() - 1);
        }
        self.spare = 0.0;
    }

    /// Advance by `dt` seconds (at most three fixed steps) and refresh the shared buffer. Returns the live count.
    pub fn step(&mut self, dt: f32) -> usize {
        if self.live.is_empty() {
            return 0;
        }
        self.spare = (self.spare + dt.max(0.0)).min(STEP * 3.0);
        while self.spare >= STEP * 0.999 {
            self.spare -= STEP;
            self.pipeline.step(
                Vector::new(0.0, -9.81, 0.0),
                &self.params,
                &mut self.islands,
                &mut self.broad,
                &mut self.narrow,
                &mut self.bodies,
                &mut self.colliders,
                &mut self.impulse,
                &mut self.multibody,
                &mut self.soft,
                &mut self.ccd,
                &(),
                &(),
            );
            let floor = self.ground_y - 6.0;
            for i in (0..self.live.len()).rev() {
                self.live[i].age += STEP;
                let y = self.bodies[self.live[i].handle].translation().y;
                // a body that went wrong (NaN) or fell away is simply gone
                if self.live[i].age > LIFE || !(y > floor) {
                    self.remove(i);
                }
            }
        }
        for (b, o) in self.live.iter().zip(self.out.chunks_exact_mut(STRIDE)) {
            let rb = &self.bodies[b.handle];
            let (p, q) = (rb.translation(), rb.rotation());
            let left = LIFE - b.age;
            let scale = if left < FADE { (left / FADE).max(0.01) } else { 1.0 };
            o.copy_from_slice(&[b.kind as f32, b.tag, scale, p.x, p.y, p.z, q.x, q.y, q.z, q.w]);
        }
        self.live.len()
    }
}

impl Default for World {
    fn default() -> Self {
        Self::new()
    }
}

// ── the C ABI ────────────────────────────────────────────────────────────────────────────────────────────
// `w` always comes from `world_new` and is used from one thread, one call at a time.

#[unsafe(no_mangle)]
pub extern "C" fn world_new() -> *mut World {
    Box::into_raw(Box::new(World::new()))
}

/// # Safety
/// `w` must come from `world_new` and not be used afterwards.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn world_free(w: *mut World) {
    drop(unsafe { Box::from_raw(w) });
}

/// Start of the shared buffer (`STRIDE` floats per live body, refreshed by `world_step`).
#[unsafe(no_mangle)]
pub extern "C" fn world_out(w: &World) -> *const f32 {
    w.out.as_ptr()
}

#[unsafe(no_mangle)]
pub extern "C" fn world_live(w: &World) -> u32 {
    w.live.len() as u32
}

#[unsafe(no_mangle)]
pub extern "C" fn world_ground(w: &mut World, y: f32, radius: f32) {
    w.set_ground(y, radius);
}

#[unsafe(no_mangle)]
pub extern "C" fn world_clear_furniture(w: &mut World) {
    w.clear_furniture();
}

#[unsafe(no_mangle)]
#[allow(clippy::too_many_arguments)]
pub extern "C" fn world_furniture(
    w: &mut World,
    ball: u32,
    x: f32,
    y: f32,
    z: f32,
    qx: f32,
    qy: f32,
    qz: f32,
    qw: f32,
    hx: f32,
    hy: f32,
    hz: f32,
) {
    let rot = Rotation::from_xyzw(qx, qy, qz, qw);
    w.add_furniture(Vector::new(x, y, z), rot, Vector::new(hx, hy, hz), ball != 0);
}

#[unsafe(no_mangle)]
#[allow(clippy::too_many_arguments)]
pub extern "C" fn world_spawn(
    w: &mut World,
    kind: u32,
    tag: f32,
    x: f32,
    y: f32,
    z: f32,
    vx: f32,
    vy: f32,
    vz: f32,
    sx: f32,
    sy: f32,
    sz: f32,
) {
    w.spawn(kind as usize, tag, Vector::new(x, y, z), Vector::new(vx, vy, vz), Vector::new(sx, sy, sz));
}

#[unsafe(no_mangle)]
pub extern "C" fn world_clear(w: &mut World) {
    w.clear();
}

#[unsafe(no_mangle)]
pub extern "C" fn world_step(w: &mut World, dt: f32) -> u32 {
    w.step(dt) as u32
}
