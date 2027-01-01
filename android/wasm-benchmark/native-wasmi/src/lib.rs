use std::time::Instant;

use wasmi::{Engine, Linker, Module, Store};

const SAMPLE_COUNT: usize = 30;
const WARMUP_SAMPLES: usize = 5;
const MAX_ITERATIONS_PER_SAMPLE: i32 = 100_000;

fn run_benchmark(wasm: &[u8], requested_iterations: i32) -> Result<String, &'static str> {
    if wasm.is_empty() || wasm.len() > 1024 * 1024 {
        return Err("fixture_size");
    }
    let iterations = requested_iterations.clamp(1, MAX_ITERATIONS_PER_SAMPLE) as usize;

    let engine_started = Instant::now();
    let engine = Engine::default();
    let engine_init_ns = engine_started.elapsed().as_nanos();

    let parse_started = Instant::now();
    let module = Module::new(&engine, wasm).map_err(|_| "module_parse")?;
    let parse_ns = parse_started.elapsed().as_nanos();

    let instantiate_started = Instant::now();
    let mut store = Store::new(&engine, ());
    let mut linker = <Linker<()>>::new(&engine);
    // Deliberately provide no imports: this fixture is pure computation + bounded memory.
    let instance = linker
        .instantiate_and_start(&mut store, &module)
        .map_err(|_| "module_instantiate_or_undeclared_import")?;
    let instantiate_ns = instantiate_started.elapsed().as_nanos();

    let add = instance
        .get_typed_func::<(i32, i32), i32>(&store, "add")
        .map_err(|_| "missing_add_export")?;

    let first_started = Instant::now();
    let first_result = add
        .call(&mut store, (20, 22))
        .map_err(|_| "first_call")?;
    let first_call_ns = first_started.elapsed().as_nanos();
    if first_result != 42 {
        return Err("incorrect_first_result");
    }

    for _ in 0..WARMUP_SAMPLES {
        for _ in 0..iterations {
            add.call(&mut store, (20, 22))
                .map_err(|_| "warmup_call")?;
        }
    }

    let mut samples = Vec::with_capacity(SAMPLE_COUNT);
    let mut checksum: i64 = 0;
    for _ in 0..SAMPLE_COUNT {
        let started = Instant::now();
        for _ in 0..iterations {
            checksum += i64::from(
                add.call(&mut store, (20, 22))
                    .map_err(|_| "sample_call")?,
            );
        }
        samples.push(started.elapsed().as_nanos());
    }

    let expected = 42_i64 * iterations as i64 * SAMPLE_COUNT as i64;
    if checksum != expected {
        return Err("checksum_mismatch");
    }

    samples.sort_unstable();
    let p50_index = ((samples.len() as f64 * 0.50).ceil() as usize)\n        .saturating_sub(1)\n        .min(samples.len() - 1);\n    let p50 = samples[p50_index];
    let p95_index = ((samples.len() as f64 * 0.95).ceil() as usize)
        .saturating_sub(1)
        .min(samples.len() - 1);
    let p95 = samples[p95_index];
    let max = *samples.last().ok_or("missing_samples")?;

    Ok(format!(
        "{{\"engineInitNs\":{engine_init_ns},\"parseNs\":{parse_ns},\"instantiateNs\":{instantiate_ns},\"firstCallNs\":{first_call_ns},\"sampleCount\":{SAMPLE_COUNT},\"iterationsPerSample\":{iterations},\"batchP50Ns\":{p50},\"batchP95Ns\":{p95},\"batchMaxNs\":{max},\"checksum\":{checksum}}}"
    ))
}

#[cfg(target_os = "android")]
mod android_jni {
    use super::run_benchmark;
    use jni::{
        errors::ThrowRuntimeExAndDefault,
        jni_mangle,
        objects::{JByteArray, JObject, JString},
        sys::jint,
        EnvUnowned,
    };

    #[jni_mangle("app.nino.wasmbenchmark.WasmiBridge")]
    pub extern "system" fn native_benchmark<'local>(
        mut unowned_env: EnvUnowned<'local>,
        _this: JObject<'local>,
        wasm: JByteArray<'local>,
        iterations: jint,
    ) -> JString<'local> {
        unowned_env
            .with_env(|env| -> jni::errors::Result<JString<'local>> {
                let bytes = env.convert_byte_array(&wasm)?;
                let report = run_benchmark(&bytes, iterations)
                    .unwrap_or_else(|_| "{\"error\":\"wasmi_benchmark_failed\"}".to_owned());
                env.new_string(report)
            })
            .resolve::<ThrowRuntimeExAndDefault>()
    }
}

#[cfg(test)]
mod tests {
    use super::run_benchmark;

    fn fixture() -> Vec<u8> {
        include_str!("../../src/main/assets/fixture.hex")
            .trim()
            .as_bytes()
            .chunks_exact(2)
            .map(|pair| {
                let text = std::str::from_utf8(pair).expect("fixture hex is UTF-8");
                u8::from_str_radix(text, 16).expect("fixture hex byte")
            })
            .collect()
    }

    #[test]
    fn shared_fixture_executes_and_checks_the_result() {
        let report = run_benchmark(&fixture(), 10).expect("Wasmi should execute fixture");
        assert!(report.contains("\"checksum\":12600"));
    }

    #[test]
    fn empty_or_oversized_fixture_is_rejected() {
        assert_eq!(run_benchmark(&[], 10), Err("fixture_size"));
        assert_eq!(run_benchmark(&vec![0; 1024 * 1024 + 1], 10), Err("fixture_size"));
    }
}
