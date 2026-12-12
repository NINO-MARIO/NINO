package app.nino.core;

/** A2: ในเครื่องทดสอบ Flux-Sim ต้องปิด OTA ทุก op ที่เปลี่ยนแปลงบันเดิล และยังอ่านสถานะได้ */
final class SimGateTests {
    static void all() {
        String[] writes = {"ota.latest", "ota.probe", "ota.remote", "ota.install", "ota.activate",
            "ota.step", "ota.remove", "ota.pin", "ota.healthy", "ota.fail"};
        for (String op : writes) {
            T.ok(SimGate.blocksOta(true, op), "sim blocks " + op);
            T.ok(!SimGate.blocksOta(false, op), "real app allows " + op);
        }
        T.ok(!SimGate.blocksOta(true, "ota.state"), "sim still reads ota.state");
        T.ok(!SimGate.blocksOta(true, "llm.chat"), "sim does not touch non-OTA ops");
        T.ok(!SimGate.blocksOta(true, null), "null op is not blocked");
    }
}
