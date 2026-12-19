// "Sensores": uso da CPU (por núcleo), uso da GPU e temperaturas, sem driver de kernel e sem administrador.
// GPU NVIDIA: nvidia-smi (vem com o driver). Outras GPUs: contador "GPU Engine" do Windows (uso, sem temperatura).
// Temperatura da CPU: só a zona térmica ACPI que o Windows expõe; muitas placas não expõem, e o widget diz isso.
use crate::cmd::hidden;
use crate::Ctx;
use serde_json::{json, Value};
use tauri::State;

/// "NVIDIA GeForce RTX 5060 Ti, 12, 39, 1740, 16311" (uma linha por placa).
pub fn parse_nvidia(out: &str) -> Vec<Value> {
    out.lines()
        .filter_map(|l| {
            let f: Vec<&str> = l.split(',').map(str::trim).collect();
            let n = |i: usize| f.get(i).and_then(|v| v.parse::<f64>().ok());
            (f.len() == 5 && n(1).is_some()).then(|| json!({ "name": f[0], "usage": n(1), "temp": n(2), "memUsed": n(3).map(|m| m * 1048576.0), "memTotal": n(4).map(|m| m * 1048576.0) }))
        })
        .collect()
}

fn nvidia() -> Vec<Value> {
    let Ok(o) = hidden("nvidia-smi").args(["--query-gpu=name,utilization.gpu,temperature.gpu,memory.used,memory.total", "--format=csv,noheader,nounits"]).output() else { return vec![] };
    if !o.status.success() {
        return vec![];
    }
    parse_nvidia(&String::from_utf8_lossy(&o.stdout))
}

#[cfg(windows)]
mod pdh {
    use std::sync::Mutex;
    use windows::core::w;
    use windows::Win32::System::Performance::*;

    pub struct Q {
        q: PDH_HQUERY,
        gpu: PDH_HCOUNTER,
        zone: PDH_HCOUNTER,
    }
    // The handles are plain PDH handles, used only under the mutex below.
    unsafe impl Send for Q {}
    pub static QUERY: Mutex<Option<Q>> = Mutex::new(None);

    fn values(c: PDH_HCOUNTER) -> Vec<(String, f64)> {
        unsafe {
            let (mut size, mut count) = (0u32, 0u32);
            PdhGetFormattedCounterArrayW(c, PDH_FMT_DOUBLE, &mut size, &mut count, None);
            if size == 0 {
                return vec![];
            }
            let mut buf = vec![0u8; size as usize];
            let items = buf.as_mut_ptr() as *mut PDH_FMT_COUNTERVALUE_ITEM_W;
            if PdhGetFormattedCounterArrayW(c, PDH_FMT_DOUBLE, &mut size, &mut count, Some(items)) != 0 {
                return vec![];
            }
            (0..count as usize)
                .map(|i| {
                    let it = &*items.add(i);
                    (it.szName.to_string().unwrap_or_default(), it.FmtValue.Anonymous.doubleValue)
                })
                .collect()
        }
    }

    /// (uso da GPU somando os motores 3D, zonas térmicas em °C). A primeira leitura só arma os contadores.
    pub fn read() -> (Option<f64>, Vec<(String, f64)>) {
        let mut g = QUERY.lock().unwrap();
        unsafe {
            if g.is_none() {
                let mut q = PDH_HQUERY::default();
                if PdhOpenQueryW(None, 0, &mut q) != 0 {
                    return (None, vec![]);
                }
                let (mut gpu, mut zone) = (PDH_HCOUNTER::default(), PDH_HCOUNTER::default());
                PdhAddEnglishCounterW(q, w!("\\GPU Engine(*engtype_3D)\\Utilization Percentage"), 0, &mut gpu);
                PdhAddEnglishCounterW(q, w!("\\Thermal Zone Information(*)\\Temperature"), 0, &mut zone);
                PdhCollectQueryData(q);
                *g = Some(Q { q, gpu, zone });
                return (None, vec![]);
            }
            let q = g.as_ref().unwrap();
            PdhCollectQueryData(q.q);
            let gpu = values(q.gpu);
            let usage = (!gpu.is_empty()).then(|| gpu.iter().map(|(_, v)| v).sum::<f64>().min(100.0));
            // Kelvin; zonas que respondem 0 não têm sensor.
            let zones = values(q.zone).into_iter().map(|(n, k)| (n, k - 273.15)).filter(|(_, c)| (20.0..=110.0).contains(c)).collect(); // outside this range the zone is not a CPU reading
            (usage, zones)
        }
    }
}

#[tauri::command(async)]
pub fn sensors_read(ctx: State<'_, Ctx>) -> Value {
    let cores: Vec<f64> = {
        let mut s = ctx.sys.lock().unwrap();
        s.sys.refresh_cpu_usage();
        // The first refresh has nothing to compare with and reads 100%: take a second sample.
        static PRIMED: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
        if !PRIMED.swap(true, std::sync::atomic::Ordering::Relaxed) {
            std::thread::sleep(sysinfo::MINIMUM_CPU_UPDATE_INTERVAL);
            s.sys.refresh_cpu_usage();
        }
        s.sys.cpus().iter().map(|c| c.cpu_usage() as f64).collect()
    };
    let cpu = if cores.is_empty() { None } else { Some(cores.iter().sum::<f64>() / cores.len() as f64) };
    #[cfg(windows)]
    let (gpu_usage, zones) = pdh::read();
    #[cfg(not(windows))]
    let (gpu_usage, zones): (Option<f64>, Vec<(String, f64)>) = (None, vec![]);
    let mut gpus = nvidia();
    if gpus.is_empty() {
        if let Some(u) = gpu_usage {
            gpus.push(json!({ "name": "GPU", "usage": u, "temp": null, "memUsed": null, "memTotal": null }));
        }
    }
    json!({
        "cpu": cpu, "cores": cores,
        "cpuTemp": zones.iter().map(|z| z.1).fold(None, |m: Option<f64>, t| Some(m.map_or(t, |m| m.max(t)))),
        "zones": zones.iter().map(|(n, t)| json!({ "name": n, "temp": t })).collect::<Vec<_>>(),
        "gpus": gpus,
    })
}

#[cfg(test)]
mod tests {
    #[test]
    fn reads_nvidia_smi() {
        let v = super::parse_nvidia("NVIDIA GeForce RTX 5060 Ti, 12, 39, 1740, 16311\n");
        assert_eq!(v[0]["name"], "NVIDIA GeForce RTX 5060 Ti");
        assert_eq!(v[0]["temp"], 39.0);
        assert_eq!(v[0]["memTotal"], 16311.0 * 1048576.0);
        assert!(super::parse_nvidia("NVIDIA-SMI has failed").is_empty());
    }
}
