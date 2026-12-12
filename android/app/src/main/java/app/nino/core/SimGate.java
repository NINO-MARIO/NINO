package app.nino.core;

/**
 * Flux-Sim: ตัดสินว่า op ของ OTA ต้องถูกปิดในเครื่องทดสอบหรือไม่
 * อยู่ใน core (ไม่มี import ของ Android) เพื่อให้ทดสอบบน JVM ได้ใน android/core-tests
 */
public final class SimGate {
    private SimGate() {}

    /** true เมื่อเป็นเครื่องทดสอบและ op เป็น OTA ที่ไม่ใช่การอ่านสถานะ */
    public static boolean blocksOta(boolean sim, String op) {
        return sim && op != null && op.startsWith("ota.") && !"ota.state".equals(op);
    }
}
