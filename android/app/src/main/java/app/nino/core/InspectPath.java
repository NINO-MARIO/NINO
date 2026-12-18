package app.nino.core;

import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.nio.charset.CharsetDecoder;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Path rules for the read-only System Inspector (pure Java, no Android imports).
 * Only the web bundle the app serves is readable through it: the caller resolves the normalized
 * path against OTA first and the built-in assets second, the same order LiveBundleHandler uses.
 * Every rejection is an InspectError with a stable code the agent can read.
 */
public final class InspectPath {

    public static final String PERMISSION_DENIED = "INSPECT_PERMISSION_DENIED";
    public static final String PATH_INVALID = "INSPECT_PATH_INVALID";
    public static final String FILE_NOT_FOUND = "INSPECT_FILE_NOT_FOUND";
    public static final String FILE_TOO_LARGE = "INSPECT_FILE_TOO_LARGE";
    public static final String BINARY_UNSUPPORTED = "INSPECT_BINARY_UNSUPPORTED";
    public static final String SOURCE_UNAVAILABLE = "INSPECT_SOURCE_UNAVAILABLE";
    public static final String READ_FAILED = "INSPECT_READ_FAILED";

    /** Hard cap on bytes returned by one read, checked before any content is sent to the agent. */
    public static final int MAX_READ_BYTES = 256 * 1024;

    /** Text extensions the inspector may return, with the MIME type reported to the agent. */
    private static final String[][] TEXT_TYPES = {
        {"html", "text/html"},
        {"htm", "text/html"},
        {"js", "text/javascript"},
        {"css", "text/css"},
        {"json", "application/json"},
        {"txt", "text/plain"},
        {"md", "text/markdown"},
    };

    private InspectPath() {}

    /** Thrown for every refused request; {@link #code} is one of the constants above. */
    public static final class InspectError extends RuntimeException {
        private static final long serialVersionUID = 1L;
        public final String code;

        public InspectError(String code, String message) {
            super(message);
            this.code = code;
        }
    }

    /**
     * Normalizes a bundle-relative path at the boundary. Rejects anything that could leave the bundle:
     * absolute paths, backslashes, NUL and control characters, percent-escapes (so encoded traversal
     * such as %2e%2e never reaches a file system), empty segments, and "." or ".." segments.
     */
    public static String normalize(String raw) {
        if (raw == null || raw.isEmpty()) throw new InspectError(PATH_INVALID, "empty path");
        if (raw.length() > 512) throw new InspectError(PATH_INVALID, "path too long");
        for (int i = 0; i < raw.length(); i++) {
            char c = raw.charAt(i);
            if (Character.isISOControl(c)) throw new InspectError(PATH_INVALID, "control character");
            if (c == '\\') throw new InspectError(PATH_INVALID, "backslash");
            if (c == '%') throw new InspectError(PATH_INVALID, "percent escape");
        }
        if (raw.charAt(0) == '/') throw new InspectError(PATH_INVALID, "absolute path");
        List<String> parts = new ArrayList<String>();
        for (String seg : raw.split("/", -1)) {
            if (seg.isEmpty() || seg.equals(".") || seg.equals("..")) {
                throw new InspectError(PATH_INVALID, "bad segment");
            }
            parts.add(seg);
        }
        StringBuilder out = new StringBuilder();
        for (String seg : parts) {
            if (out.length() > 0) out.append('/');
            out.append(seg);
        }
        return out.toString();
    }

    /** MIME type for a normalized path if it is an allowed text file, otherwise null (binary or unknown). */
    public static String textMimeFor(String normalized) {
        int dot = normalized.lastIndexOf('.');
        int slash = normalized.lastIndexOf('/');
        if (dot < 0 || dot < slash) return null;
        String ext = normalized.substring(dot + 1).toLowerCase(Locale.ROOT);
        for (String[] t : TEXT_TYPES) {
            if (t[0].equals(ext)) return t[1];
        }
        return null;
    }

    /**
     * Decodes bytes as strict UTF-8. Content that is not valid UTF-8 counts as binary, so it is refused
     * instead of being returned with replacement characters.
     */
    public static String decodeText(byte[] bytes) {
        if (bytes.length > MAX_READ_BYTES) throw new InspectError(FILE_TOO_LARGE, "over the read cap");
        CharsetDecoder dec = StandardCharsets.UTF_8.newDecoder()
            .onMalformedInput(CodingErrorAction.REPORT)
            .onUnmappableCharacter(CodingErrorAction.REPORT);
        try {
            return dec.decode(ByteBuffer.wrap(bytes)).toString();
        } catch (CharacterCodingException e) {
            throw new InspectError(BINARY_UNSUPPORTED, "not valid UTF-8 text");
        }
    }
}
