//! Pond water: a height field that really carries waves, with things floating on it.
//!
//! The surface follows the shallow-water wave equation with surface tension: rings spread, the fine ripples run
//! ahead of the big ones, everything bounces back off the bank and dies down. Lily pads float in it both ways:
//! the water lifts, tilts and nudges them, and a pad that is pushed down pushes the water away. Like the rest of
//! this crate it is decoration only (P5). Lengths are play units; the pond is an ellipse round the origin.

/// Two solver steps for each fixed 1/60 s step: the finest ripples stay stable.
const SUB: usize = 2;
const H: f32 = crate::STEP / SUB as f32;
/// Speed² of long waves (gravity × depth of about 0.3).
const C2: f32 = 2.9;
/// Surface tension: how much faster short ripples run.
const TENSION: f32 = 0.004;
/// Viscosity (kills the shortest ripples first) and the slow loss of every wave.
const VISCOSITY: f32 = 0.014;
const LOSS: f32 = 0.55;
/// No wave is ever higher than this, whatever is thrown in.
const TOP: f32 = 0.22;
/// Buoyancy spring of a leaf (per unit of its mass), and how hard it presses back on the water.
const LIFT: f32 = 95.0;
const PRESS: f32 = 0.5;
/// Floats per floating thing in the shared buffer: x, y, z, slope along x, slope along z.
const FLOAT_STRIDE: usize = 5;
const MAX_FLOATS: usize = 40;

#[derive(Clone, Copy, Default)]
struct Float {
    home: [f32; 2],
    r: f32,
    /// How deep its passenger presses it.
    load: f32,
    off: [f32; 2],
    voff: [f32; 2],
    y: f32,
    vy: f32,
    tilt: [f32; 2],
    vtilt: [f32; 2],
}

pub struct Pool {
    nx: usize,
    nz: usize,
    rx: f32,
    rz: f32,
    dx: f32,
    dz: f32,
    h: Vec<f32>,
    v: Vec<f32>,
    lap: Vec<f32>,
    was: Vec<f32>,
    lap2: Vec<f32>,
    /// 0 = bank, otherwise the share of a wave's speed a cell keeps each solver step.
    keep: Vec<f32>,
    cells: f32,
    floats: Vec<Float>,
    wind: f32,
    time: f32,
    spare: f32,
    tex: Vec<u16>,
    out: Vec<f32>,
}

/// Half-float bits (the texture is RGBA16F: smooth filtering on every GPU).
fn half(x: f32) -> u16 {
    let b = x.to_bits();
    let sign = ((b >> 16) & 0x8000) as u16;
    let e = ((b >> 23) & 0xff) as i32 - 112;
    if e <= 0 {
        return sign;
    }
    if e >= 31 {
        return sign | 0x7bff;
    }
    sign | ((e as u16) << 10) | ((b >> 13) & 0x3ff) as u16
}

impl Pool {
    pub fn new(nx: usize, nz: usize, rx: f32, rz: f32) -> Self {
        let (nx, nz) = (nx.clamp(8, 256), nz.clamp(8, 256));
        let n = nx * nz;
        let (dx, dz) = (2.0 * rx / nx as f32, 2.0 * rz / nz as f32);
        let mut keep = vec![0.0; n];
        let mut cells = 0.0;
        for j in 1..nz - 1 {
            for i in 1..nx - 1 {
                let x = (i as f32 + 0.5) * dx - rx;
                let z = (j as f32 + 0.5) * dz - rz;
                let e = ((x / rx).powi(2) + (z / rz).powi(2)).sqrt();
                if e < 0.985 {
                    // the shallow edge swallows part of each wave, the rest comes back
                    let shallow = ((e - 0.86) / 0.12).clamp(0.0, 1.0);
                    keep[j * nx + i] = 1.0 - (LOSS + 5.0 * shallow * shallow) * H;
                    cells += 1.0;
                }
            }
        }
        Pool {
            nx,
            nz,
            rx,
            rz,
            dx,
            dz,
            h: vec![0.0; n],
            v: vec![0.0; n],
            lap: vec![0.0; n],
            was: vec![0.0; n],
            lap2: vec![0.0; n],
            keep,
            cells: f32::max(cells, 1.0),
            floats: Vec::with_capacity(MAX_FLOATS),
            wind: 0.0,
            time: 0.0,
            spare: 0.0,
            tex: vec![0; n * 4],
            out: vec![0.0; MAX_FLOATS * FLOAT_STRIDE],
        }
    }

    /// Visit the cells within `r` of (x, z): index, offset from the middle, squared distance / r².
    fn near(&self, x: f32, z: f32, r: f32, mut f: impl FnMut(usize, f32, f32, f32)) {
        let cell = |p: f32, half: f32, d: f32, n: usize| (((p + half) / d).max(0.0) as usize).min(n - 1);
        for j in cell(z - r, self.rz, self.dz, self.nz)..=cell(z + r, self.rz, self.dz, self.nz) {
            for i in cell(x - r, self.rx, self.dx, self.nx)..=cell(x + r, self.rx, self.dx, self.nx) {
                let c = j * self.nx + i;
                let ox = (i as f32 + 0.5) * self.dx - self.rx - x;
                let oz = (j as f32 + 0.5) * self.dz - self.rz - z;
                let q = (ox * ox + oz * oz) / (r * r);
                if q < 1.0 && self.keep[c] > 0.0 {
                    f(c, ox, oz, q);
                }
            }
        }
    }

    /// Something falls in at (x, z): a dent with a raised rim, no water made or lost. `r` its size, `power` its
    /// speed (0.2 a raindrop's kiss … 3 a frog).
    pub fn drop(&mut self, x: f32, z: f32, r: f32, power: f32) {
        if !(x.is_finite() && z.is_finite() && r > 0.0 && power.is_finite()) {
            return;
        }
        let r = r.max(self.dx * 1.3);
        let mut v = core::mem::take(&mut self.v);
        self.near(x, z, r * 2.2, |c, _, _, q| {
            let q = q * 4.84;
            v[c] -= power * (1.0 - q) * (-q).exp();
        });
        self.v = v;
    }

    pub fn set_floats(&mut self, n: usize) {
        self.floats.clear();
        self.floats.resize(n.min(MAX_FLOATS), Float::default());
    }

    pub fn place(&mut self, i: usize, x: f32, z: f32, r: f32, load: f32) {
        if let Some(f) = self.floats.get_mut(i) {
            f.home = [x, z];
            f.r = r;
            f.load = load;
        }
    }

    /// Kick a floating thing: down with `vy`, tipping it along x / z.
    pub fn push(&mut self, i: usize, vy: f32, sx: f32, sz: f32) {
        if let Some(f) = self.floats.get_mut(i) {
            f.vy += vy;
            f.vtilt[0] += sx;
            f.vtilt[1] += sz;
        }
    }

    pub fn set_wind(&mut self, wind: f32) {
        self.wind = wind;
    }

    fn waves(&mut self) {
        let nx = self.nx;
        let (ix, iz) = (1.0 / (self.dx * self.dx), 1.0 / (self.dz * self.dz));
        // a bank cell mirrors its neighbour (nothing flows through it), so waves bounce off the edge
        // (whole rows at a time, so the compiler can work on four cells at once)
        let lap = |a: &[f32], keep: &[f32], out: &mut [f32]| {
            for j in 1..a.len() / nx - 1 {
                let (up, mid, down) = (&a[(j - 1) * nx..][..nx], &a[j * nx..][..nx], &a[(j + 1) * nx..][..nx]);
                let (ku, km, kd) = (&keep[(j - 1) * nx..][..nx], &keep[j * nx..][..nx], &keep[(j + 1) * nx..][..nx]);
                let o = &mut out[j * nx..][..nx];
                let wet = |k: f32| if k > 0.0 { 1.0 } else { 0.0 };
                for i in 1..nx - 1 {
                    let m = mid[i];
                    let x = (mid[i - 1] - m) * wet(km[i - 1]) + (mid[i + 1] - m) * wet(km[i + 1]);
                    let z = (up[i] - m) * wet(ku[i]) + (down[i] - m) * wet(kd[i]);
                    o[i] = (x * ix + z * iz) * wet(km[i]);
                }
            }
        };
        core::mem::swap(&mut self.lap, &mut self.was);
        lap(&self.h, &self.keep, &mut self.lap);
        lap(&self.lap, &self.keep, &mut self.lap2);
        // a light breeze: two long crossing swells pushed along by pressure (sums of angles: few sines)
        let t = self.time;
        let blow = |k: f32, s: f32, n: usize, d: f32, half: f32| -> Vec<[f32; 2]> {
            (0..n).map(|i| ((i as f32 * d - half) * k + s).sin_cos().into()).collect()
        };
        let (ax, az) = (blow(1.9, -t * 2.6, nx, self.dx, self.rx), blow(1.1, 0.0, self.nz, self.dz, self.rz));
        let (bx, bz) = (blow(-1.2, -t * 3.7, nx, self.dx, self.rx), blow(2.6, 0.0, self.nz, self.dz, self.rz));
        for j in 1..self.nz - 1 {
            let at = j * nx..(j + 1) * nx;
            let (keep, l, l2, was) =
                (&self.keep[at.clone()], &self.lap[at.clone()], &self.lap2[at.clone()], &self.was[at.clone()]);
            let v = &mut self.v[at];
            let (ax, bx) = (&ax[..nx], &bx[..nx]);
            let ([a0, a1], [b0, b1]) = (az[j], bz[j]);
            for i in 0..nx {
                let air = ax[i][0] * a1 + ax[i][1] * a0 + bx[i][0] * b1 + bx[i][1] * b0;
                let a = C2 * l[i] - TENSION * l2[i] + VISCOSITY / H * (l[i] - was[i]) + self.wind * air;
                v[i] = (v[i] + a * H) * keep[i];
            }
        }
        for (h, v) in self.h.iter_mut().zip(self.v.iter_mut()) {
            *h += *v * H;
            // too high, or not a number at all: calm that spot
            if !(h.abs() < TOP) {
                *h = if h.is_finite() { h.clamp(-TOP, TOP) } else { 0.0 };
                *v = 0.0;
            }
        }
    }

    fn float(&mut self) {
        let mut floats = core::mem::take(&mut self.floats);
        let mut v = core::mem::take(&mut self.v);
        for f in floats.iter_mut().filter(|f| f.r > 0.0) {
            let (x, z) = (f.home[0] + f.off[0], f.home[1] + f.off[1]);
            let (mut n, mut h, mut vh, mut sx, mut sz, mut xx, mut zz) = (0.0, 0.0, 0.0, 0.0, 0.0, 1e-6, 1e-6);
            self.near(x, z, f.r, |c, ox, oz, _| {
                n += 1.0;
                h += self.h[c];
                vh += v[c];
                sx += self.h[c] * ox;
                sz += self.h[c] * oz;
                xx += ox * ox;
                zz += oz * oz;
            });
            if n == 0.0 {
                continue;
            }
            let (h, vh, slope) = (h / n, vh / n, [sx / xx, sz / zz]);
            let sunk = h - f.y;
            f.vy += (LIFT * (sunk - f.load) - 5.0 * (f.vy - vh)) * H;
            f.y = (f.y + f.vy * H).clamp(-TOP, TOP);
            for k in 0..2 {
                f.vtilt[k] += (160.0 * (slope[k] - f.tilt[k]) - 7.0 * f.vtilt[k]) * H;
                f.tilt[k] = (f.tilt[k] + f.vtilt[k] * H).clamp(-0.35, 0.35);
                // it slides down the slope a little; its stalk pulls it home
                f.voff[k] += (-4.0 * slope[k] - 9.0 * f.off[k] - 2.4 * f.voff[k]) * H;
                f.off[k] = (f.off[k] + f.voff[k] * H).clamp(-0.09, 0.09);
            }
            let press = PRESS * LIFT * sunk * H;
            self.near(x, z, f.r, |c, _, _, q| {
                // the leaf lies on the skin of the water: it presses it down and holds small ripples still
                v[c] = v[c] * (1.0 - 2.5 * H * (1.0 - q)) - press * (1.0 - q * q);
            });
        }
        self.v = v;
        self.floats = floats;
    }

    /// Advance by `dt` seconds (at most three fixed steps) and refresh the texture and the floating things.
    pub fn step(&mut self, dt: f32) {
        self.spare = (self.spare + dt.max(0.0)).min(crate::STEP * 3.0);
        while self.spare >= crate::STEP * 0.999 {
            self.spare -= crate::STEP;
            for _ in 0..SUB {
                self.time = (self.time + H) % 3600.0;
                self.waves();
                self.float();
            }
            // the amount of water never changes: take out what rounding (and leaning leaves) added
            let mean = self.h.iter().sum::<f32>() / self.cells;
            for (h, k) in self.h.iter_mut().zip(&self.keep) {
                if *k > 0.0 {
                    *h -= mean;
                }
            }
        }
        self.write();
    }

    /// Texture: height, slope along x, slope along z, −curvature (light gathers under a crest).
    fn write(&mut self) {
        let nx = self.nx;
        for c in nx..self.h.len() - nx {
            if self.keep[c] == 0.0 {
                continue;
            }
            let at = |n: usize| if self.keep[n] > 0.0 { self.h[n] } else { self.h[c] };
            let px = [
                self.h[c],
                (at(c + 1) - at(c - 1)) / (2.0 * self.dx),
                (at(c + nx) - at(c - nx)) / (2.0 * self.dz),
                -self.lap[c],
            ];
            for (o, p) in self.tex[c * 4..c * 4 + 4].iter_mut().zip(px) {
                *o = half(p);
            }
        }
        for (f, o) in self.floats.iter().zip(self.out.chunks_exact_mut(FLOAT_STRIDE)) {
            o.copy_from_slice(&[f.home[0] + f.off[0], f.y, f.home[1] + f.off[1], f.tilt[0], f.tilt[1]]);
        }
    }
}

// ── the C ABI (same rules as in lib.rs) ──────────────────────────────────────────────────────────────────

#[unsafe(no_mangle)]
pub extern "C" fn pool_new(nx: u32, nz: u32, rx: f32, rz: f32) -> *mut Pool {
    Box::into_raw(Box::new(Pool::new(nx as usize, nz as usize, rx, rz)))
}

/// # Safety
/// `p` must come from `pool_new` and not be used afterwards.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn pool_free(p: *mut Pool) {
    drop(unsafe { Box::from_raw(p) });
}

/// RGBA16F texels, `nx × nz`.
#[unsafe(no_mangle)]
pub extern "C" fn pool_texture(p: &Pool) -> *const u16 {
    p.tex.as_ptr()
}

#[unsafe(no_mangle)]
pub extern "C" fn pool_out(p: &Pool) -> *const f32 {
    p.out.as_ptr()
}

#[unsafe(no_mangle)]
pub extern "C" fn pool_drop(p: &mut Pool, x: f32, z: f32, r: f32, power: f32) {
    p.drop(x, z, r, power);
}

#[unsafe(no_mangle)]
pub extern "C" fn pool_floats(p: &mut Pool, n: u32) {
    p.set_floats(n as usize);
}

#[unsafe(no_mangle)]
pub extern "C" fn pool_place(p: &mut Pool, i: u32, x: f32, z: f32, r: f32, load: f32) {
    p.place(i as usize, x, z, r, load);
}

#[unsafe(no_mangle)]
pub extern "C" fn pool_push(p: &mut Pool, i: u32, vy: f32, sx: f32, sz: f32) {
    p.push(i as usize, vy, sx, sz);
}

#[unsafe(no_mangle)]
pub extern "C" fn pool_wind(p: &mut Pool, wind: f32) {
    p.set_wind(wind);
}

#[unsafe(no_mangle)]
pub extern "C" fn pool_step(p: &mut Pool, dt: f32) {
    p.step(dt);
}
