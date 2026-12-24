//! Jelly shells: a closed skin of 642 points that keeps its volume — slimes on a tray, soap bubbles in the air.
//!
//! Extended position based dynamics (XPBD, small substeps): every edge of the skin is a spring, the whole skin
//! encloses a fixed volume (squeeze one side and the other bulges), a soft pull brings it back to a ball, and a
//! floor flattens what sits on it. Lengths are in ball radii, the rest shape is the unit ball round the origin.
//! Decoration only (P5): the page draws the plain ball when this module cannot run.

/// Solver steps for each fixed 1/60 s step.
const SUB: usize = 4;
const H: f32 = crate::STEP / SUB as f32;
/// No point leaves the ball's surroundings, whatever pokes it.
const REACH: f32 = 1.75;
const MAX_SPEED: f32 = 14.0;
/// Pull of the whole body back to its place (1/s²).
const LEASH: f32 = 90.0;
/// Below this height the drawn skin is smoothed: a flat floor leaves a zigzag hem where the last points lift off.
const HEM: f32 = -0.55;

type V = [f32; 3];

fn add(a: V, b: V, k: f32) -> V {
    [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
}
fn sub(a: V, b: V) -> V {
    add(a, b, -1.0)
}
fn dot(a: V, b: V) -> f32 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
fn cross(a: V, b: V) -> V {
    [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}
fn unit(a: V) -> V {
    let l = dot(a, a).sqrt().max(1e-9);
    [a[0] / l, a[1] / l, a[2] / l]
}

/// What the skin is made of.
struct Stuff {
    /// Pull back to the ball (1/s²).
    shape: f32,
    /// Springs along the skin (1/s²).
    skin: f32,
    /// Share of the speed lost per second.
    loss: f32,
    gravity: f32,
    /// Something to sit on at the ball's lowest point.
    floor: bool,
}

const STUFFS: [Stuff; 2] = [
    Stuff { shape: 70.0, skin: 400.0, loss: 2.0, gravity: 3.6, floor: true }, // slime
    Stuff { shape: 40.0, skin: 420.0, loss: 1.5, gravity: 0.0, floor: false }, // soap bubble
];

pub struct Jelly {
    stuff: &'static Stuff,
    rest: Vec<V>,
    at: Vec<V>,
    was: Vec<V>,
    vel: Vec<V>,
    grad: Vec<V>,
    count: Vec<f32>,
    edges: Vec<(u32, u32, f32)>,
    tris: Vec<u32>,
    volume: f32,
    spare: f32,
    /// x, y, z and normal of every point, as the page draws it.
    out: Vec<f32>,
}

/// The unit ball as an icosahedron cut `cuts` times: points, triangles.
fn ball(cuts: usize) -> (Vec<V>, Vec<u32>) {
    let t = (1.0 + 5f32.sqrt()) / 2.0;
    let mut pts: Vec<V> = Vec::new();
    for (a, b) in [(-1.0, t), (1.0, t), (-1.0, -t), (1.0, -t)] {
        pts.push(unit([a, b, 0.0]));
    }
    for (a, b) in [(-1.0, t), (1.0, t), (-1.0, -t), (1.0, -t)] {
        pts.push(unit([0.0, a, b]));
    }
    for (a, b) in [(-1.0, t), (1.0, t), (-1.0, -t), (1.0, -t)] {
        pts.push(unit([b, 0.0, a]));
    }
    let mut tris: Vec<u32> = vec![
        0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4,
        3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1,
    ];
    for _ in 0..cuts {
        let mut mid: Vec<(u32, u32, u32)> = Vec::new();
        let mut half = |a: u32, b: u32, pts: &mut Vec<V>| {
            let (a, b) = (a.min(b), a.max(b));
            if let Some(m) = mid.iter().find(|m| m.0 == a && m.1 == b) {
                return m.2;
            }
            pts.push(unit(add(pts[a as usize], pts[b as usize], 1.0)));
            mid.push((a, b, pts.len() as u32 - 1));
            pts.len() as u32 - 1
        };
        let mut next = Vec::with_capacity(tris.len() * 4);
        for f in tris.chunks_exact(3) {
            let (a, b, c) = (f[0], f[1], f[2]);
            let (ab, bc, ca) = (half(a, b, &mut pts), half(b, c, &mut pts), half(c, a, &mut pts));
            next.extend_from_slice(&[a, ab, ca, b, bc, ab, c, ca, bc, ab, bc, ca]);
        }
        tris = next;
    }
    (pts, tris)
}

impl Jelly {
    pub fn new(stuff: usize) -> Self {
        let (rest, tris) = ball(3);
        let mut edges = Vec::with_capacity(tris.len() / 2);
        for f in tris.chunks_exact(3) {
            for (a, b) in [(f[0], f[1]), (f[1], f[2]), (f[2], f[0])] {
                // each edge belongs to two triangles, once in each direction
                if a < b {
                    let d = sub(rest[a as usize], rest[b as usize]);
                    edges.push((a, b, dot(d, d).sqrt()));
                }
            }
        }
        let n = rest.len();
        let mut j = Jelly {
            stuff: &STUFFS[stuff.min(STUFFS.len() - 1)],
            at: rest.clone(),
            was: rest.clone(),
            vel: vec![[0.0; 3]; n],
            grad: vec![[0.0; 3]; n],
            count: vec![0.0; n],
            rest,
            edges,
            tris,
            volume: 0.0,
            spare: 0.0,
            out: vec![0.0; n * 6],
        };
        j.volume = j.measure();
        j.write();
        j
    }

    /// The volume inside; leaves in `grad` how each point changes it (which is also its outward normal).
    fn measure(&mut self) -> f32 {
        self.grad.fill([0.0; 3]);
        let mut six = 0.0;
        for f in self.tris.chunks_exact(3) {
            let (a, b, c) = (f[0] as usize, f[1] as usize, f[2] as usize);
            let (pa, pb, pc) = (self.at[a], self.at[b], self.at[c]);
            // the triangle's own area vector: the same total as the three exact gradients, and a true normal
            let n = cross(sub(pb, pa), sub(pc, pa));
            six += dot(pa, n);
            for i in [a, b, c] {
                self.grad[i] = add(self.grad[i], n, 1.0 / 6.0);
            }
        }
        six / 6.0
    }

    /// Push the side that faces `dir` inward.
    pub fn poke(&mut self, dir: V, strength: f32) {
        let dir = unit(dir);
        for (v, r) in self.vel.iter_mut().zip(&self.rest) {
            let f = dot(*r, dir).max(0.0);
            *v = add(*v, dir, -strength * f * f * f);
        }
    }

    /// Kick the whole skin along `dir` (a jump, a yank).
    pub fn kick(&mut self, by: V) {
        for v in &mut self.vel {
            *v = add(*v, by, 1.0);
        }
    }

    fn sub_step(&mut self, pull: V, volume: f32) {
        let s = self.stuff;
        let keep = (-s.loss * H).exp();
        for i in 0..self.at.len() {
            let mut v = add(self.vel[i], pull, H);
            for c in &mut v {
                *c = (*c * keep).clamp(-MAX_SPEED, MAX_SPEED);
            }
            self.was[i] = self.at[i];
            self.at[i] = add(self.at[i], v, H);
        }
        // back to a ball round its own middle, softly (an implicit spring: stable however stiff) …
        let n = self.at.len() as f32;
        let mid = self.at.iter().fold([0.0; 3], |m, p| add(m, *p, 1.0 / n));
        let k = s.shape * H * H;
        let back = k / (1.0 + k);
        // … while a leash holds that middle where the page puts the body; what sits on a floor rests on it by itself
        let k = LEASH * H * H;
        let leash = k / (1.0 + k);
        let tug = [-mid[0] * leash, -(if s.floor { mid[1].max(0.0) } else { mid[1] }) * leash, -mid[2] * leash];
        for (p, r) in self.at.iter_mut().zip(&self.rest) {
            let goal = add(*r, mid, 1.0);
            *p = add(add(*p, sub(goal, *p), back), tug, 1.0);
        }
        let k = s.skin * H * H;
        let share = k / (1.0 + 2.0 * k);
        for &(a, b, len) in &self.edges {
            let (a, b) = (a as usize, b as usize);
            let d = sub(self.at[b], self.at[a]);
            let l = dot(d, d).sqrt().max(1e-6);
            let m = (l - len) / l * share;
            self.at[a] = add(self.at[a], d, m);
            self.at[b] = add(self.at[b], d, -m);
        }
        // what goes in on one side comes out on the other
        let off = self.measure() - volume;
        let sum: f32 = self.grad.iter().map(|g| dot(*g, *g)).sum();
        let m = -off / sum.max(1e-6);
        for (p, g) in self.at.iter_mut().zip(&self.grad) {
            *p = add(*p, *g, m);
        }
        for i in 0..self.at.len() {
            let mut p = self.at[i];
            if s.floor && p[1] < -1.0 {
                p[1] = -1.0;
                // the tray grips it a little: it does not skate while it wobbles
                p[0] += (self.was[i][0] - p[0]) * 0.3;
                p[2] += (self.was[i][2] - p[2]) * 0.3;
            }
            let l = dot(p, p).sqrt();
            if !(l < REACH) {
                // too far, or no number at all: back onto the ball
                p = if l.is_finite() { add([0.0; 3], p, REACH / l) } else { self.rest[i] };
                self.was[i] = p;
            }
            self.at[i] = p;
            self.vel[i] = add([0.0; 3], sub(p, self.was[i]), 1.0 / H);
        }
    }

    /// What the page draws: the points (their hem smoothed) and the way each one faces.
    fn write(&mut self) {
        self.was.copy_from_slice(&self.at);
        if self.stuff.floor {
            for _ in 0..3 {
                self.grad.fill([0.0; 3]);
                self.count.fill(0.0);
                for &(a, b, _) in &self.edges {
                    let (a, b) = (a as usize, b as usize);
                    self.grad[a] = add(self.grad[a], self.at[b], 1.0);
                    self.grad[b] = add(self.grad[b], self.at[a], 1.0);
                    self.count[a] += 1.0;
                    self.count[b] += 1.0;
                }
                for ((p, g), n) in self.at.iter_mut().zip(&self.grad).zip(&self.count) {
                    let share = ((HEM - p[1]) * 4.0).clamp(0.0, 0.6);
                    *p = add(*p, sub(add([0.0; 3], *g, 1.0 / n), *p), share);
                }
            }
        }
        self.measure();
        for ((p, g), o) in self.at.iter().zip(&self.grad).zip(self.out.chunks_exact_mut(6)) {
            o[..3].copy_from_slice(p);
            o[3..].copy_from_slice(&unit(*g));
        }
        self.at.copy_from_slice(&self.was);
    }

    /// Advance; `accel` = how its carrier speeds up (it lags behind), `swell` = breathing (share of the volume).
    pub fn step(&mut self, dt: f32, accel: V, swell: f32) {
        self.spare = (self.spare + dt.max(0.0)).min(crate::STEP * 3.0);
        let pull = [-accel[0], -accel[1] - self.stuff.gravity, -accel[2]];
        let mut moved = false;
        while self.spare >= crate::STEP * 0.999 {
            self.spare -= crate::STEP;
            for _ in 0..SUB {
                self.sub_step(pull, self.volume * (1.0 + swell));
            }
            moved = true;
        }
        if moved {
            self.write();
        }
    }
}

// ── the C ABI (same rules as in lib.rs) ──────────────────────────────────────────────────────────────────

/// 0 = slime (sits on a floor), 1 = soap bubble (floats).
#[unsafe(no_mangle)]
pub extern "C" fn jelly_new(stuff: u32) -> *mut Jelly {
    Box::into_raw(Box::new(Jelly::new(stuff as usize)))
}

/// # Safety
/// `j` must come from `jelly_new` and not be used afterwards.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn jelly_free(j: *mut Jelly) {
    drop(unsafe { Box::from_raw(j) });
}

#[unsafe(no_mangle)]
pub extern "C" fn jelly_points(j: &Jelly) -> u32 {
    j.at.len() as u32
}

/// Position and normal, six floats a point.
#[unsafe(no_mangle)]
pub extern "C" fn jelly_out(j: &Jelly) -> *const f32 {
    j.out.as_ptr()
}

#[unsafe(no_mangle)]
pub extern "C" fn jelly_corners(j: &Jelly) -> u32 {
    j.tris.len() as u32
}

#[unsafe(no_mangle)]
pub extern "C" fn jelly_faces(j: &Jelly) -> *const u32 {
    j.tris.as_ptr()
}

#[unsafe(no_mangle)]
pub extern "C" fn jelly_poke(j: &mut Jelly, x: f32, y: f32, z: f32, strength: f32) {
    j.poke([x, y, z], strength);
}

#[unsafe(no_mangle)]
pub extern "C" fn jelly_kick(j: &mut Jelly, x: f32, y: f32, z: f32) {
    j.kick([x, y, z]);
}

#[unsafe(no_mangle)]
pub extern "C" fn jelly_step(j: &mut Jelly, dt: f32, ax: f32, ay: f32, az: f32, swell: f32) {
    j.step(dt, [ax, ay, az], swell);
}

#[cfg(test)]
mod tests {
    use super::*;

    fn run(j: &mut Jelly, secs: f32, accel: V) {
        for _ in 0..(secs * 60.0) as usize {
            j.step(1.0 / 60.0, accel, 0.0);
        }
    }
    fn end(j: &Jelly, axis: usize, sign: f32) -> f32 {
        j.at.iter().map(|p| p[axis] * sign).fold(f32::MIN, f32::max) * sign
    }

    #[test]
    fn faces_look_outward() {
        let j = Jelly::new(0);
        assert_eq!((j.at.len(), j.tris.len(), j.edges.len()), (642, 3840, 1920));
        assert!(j.volume > 4.0 && j.volume < 4.19);
        // every normal points away from the middle (the drawn hem is pulled in a little, so compare directions)
        let out = |o: &[f32]| dot(unit([o[0], o[1], o[2]]), [o[3], o[4], o[5]]);
        assert!(j.out.chunks_exact(6).all(|o| out(o) > 0.97));
    }

    #[test]
    fn slime_sits_flat_and_still() {
        let mut j = Jelly::new(0);
        run(&mut j, 6.0, [0.0; 3]);
        let flat = j.at.iter().filter(|p| p[1] < -0.999).count();
        println!("top {} side {} flat {}", end(&j, 1, 1.0), end(&j, 0, 1.0), flat);
        assert!(end(&j, 1, -1.0) >= -1.0);
        assert!(flat > 12, "flat {flat}");
        assert!(end(&j, 1, 1.0) < 0.97 && end(&j, 0, 1.0) > 1.01);
        assert!(j.vel.iter().all(|v| dot(*v, *v) < 0.01));
    }

    #[test]
    fn poke_bulges_the_other_side_and_rings_down() {
        for stuff in 0..2 {
            let mut j = Jelly::new(stuff);
            run(&mut j, 5.0, [0.0; 3]);
            let rest = end(&j, 0, 1.0);
            j.poke([0.0, 0.0, 1.0], 5.0);
            let (mut wide, mut swings, mut last) = (0f32, 0, 0f32);
            for _ in 0..90 {
                j.step(1.0 / 60.0, [0.0; 3], 0.0);
                let d = end(&j, 0, 1.0) - rest;
                wide = wide.max(d);
                if d * last < 0.0 {
                    swings += 1;
                }
                last = d;
            }
            println!("stuff {stuff}: wide {wide} swings {swings}");
            assert!(wide > 0.04 && swings >= 2);
            run(&mut j, 8.0, [0.0; 3]);
            assert!((end(&j, 0, 1.0) - rest).abs() < 0.01);
        }
    }

    #[test]
    fn lags_behind_and_survives_anything() {
        let mut j = Jelly::new(0);
        run(&mut j, 0.25, [30.0, 0.0, 0.0]);
        assert!(end(&j, 0, -1.0) < -1.05);
        j.poke([0.0, 1.0, 0.0], 1e6);
        j.kick([f32::NAN, 0.0, 0.0]);
        run(&mut j, 6.0, [0.0; 3]);
        assert!(j.at.iter().all(|p| dot(*p, *p).sqrt() <= REACH + 1e-3));
        let v = j.measure();
        assert!((v / j.volume - 1.0).abs() < 0.03, "volume {v}");
    }

    #[test]
    fn eight_slimes_are_cheap() {
        let mut all: Vec<Jelly> = (0..8).map(|_| Jelly::new(0)).collect();
        let t = std::time::Instant::now();
        for _ in 0..60 {
            all.iter_mut().for_each(|j| j.step(1.0 / 60.0, [0.0; 3], 0.0));
        }
        println!("8 slimes: {:.2} ms a frame", t.elapsed().as_secs_f32() * 1000.0 / 60.0);
    }
}
