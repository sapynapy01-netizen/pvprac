//! CPU and memory of the running game, for the console window.
use std::time::Instant;

#[cfg(windows)]
mod imp {
    use std::time::Instant;
    #[repr(C)]
    struct Counters { cb: u32, page_faults: u32, peak_ws: usize, ws: usize, a: usize, b: usize, c: usize, d: usize, pagefile: usize, peak_pagefile: usize }
    extern "system" {
        fn OpenProcess(access: u32, inherit: i32, pid: u32) -> isize;
        fn CloseHandle(h: isize) -> i32;
        fn GetProcessTimes(h: isize, creation: *mut u64, exit: *mut u64, kernel: *mut u64, user: *mut u64) -> i32;
        fn K32GetProcessMemoryInfo(h: isize, c: *mut Counters, cb: u32) -> i32;
    }
    pub struct Sampler { h: isize, last_cpu: u64, last_at: Instant, cores: f64 }
    impl Sampler {
        pub fn new(pid: u32) -> Self {
            let h = unsafe { OpenProcess(0x1010, 0, pid) };
            let cores = std::thread::available_parallelism().map(|n| n.get() as f64).unwrap_or(1.0);
            Sampler { h, last_cpu: 0, last_at: Instant::now(), cores }
        }
        /// (cpu percent of the whole machine, working set in MB)
        pub fn sample(&mut self) -> (f64, u64) {
            if self.h == 0 { return (0.0, 0); }
            let (mut cr, mut ex, mut ke, mut us) = (0u64, 0u64, 0u64, 0u64);
            let ok = unsafe { GetProcessTimes(self.h, &mut cr, &mut ex, &mut ke, &mut us) };
            let mut cpu = 0.0;
            if ok != 0 {
                let total = ke + us;
                let dt = self.last_at.elapsed().as_secs_f64();
                if self.last_cpu > 0 && dt > 0.05 { cpu = ((total.saturating_sub(self.last_cpu)) as f64 / 1.0e7) / dt / self.cores * 100.0; }
                self.last_cpu = total.max(1); self.last_at = Instant::now();
            }
            let mut c = Counters { cb: std::mem::size_of::<Counters>() as u32, page_faults: 0, peak_ws: 0, ws: 0, a: 0, b: 0, c: 0, d: 0, pagefile: 0, peak_pagefile: 0 };
            let mem = if unsafe { K32GetProcessMemoryInfo(self.h, &mut c, c.cb) } != 0 { (c.ws / 1_048_576) as u64 } else { 0 };
            (cpu.clamp(0.0, 100.0), mem)
        }
    }
    impl Drop for Sampler { fn drop(&mut self) { if self.h != 0 { unsafe { CloseHandle(self.h); } } } }
}

#[cfg(not(windows))]
mod imp {
    pub struct Sampler;
    impl Sampler { pub fn new(_pid: u32) -> Self { Sampler } pub fn sample(&mut self) -> (f64, u64) { (0.0, 0) } }
}

pub use imp::Sampler;
#[allow(dead_code)]
pub fn since(t: Instant) -> u64 { t.elapsed().as_secs() }
