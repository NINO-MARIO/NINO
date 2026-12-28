package app.nino.core;

import java.nio.charset.StandardCharsets;

final class InspectTests {
    static void all() {
        // ---- path safety: every escape must be refused with PATH_INVALID ----
        String[] bad = {"", "../x.js", "a/../b.js", "./a.js", "a//b.js", "/etc/passwd", "js\\app.js",
            "%2e%2e/x.js", "%252e%252e/x.js", "a\u0000b.js", "a\nb.js", "a\u007fb.js", "a\u0080b.js", "a\u009fb.js", "a/", "js/."};
        for (String b : bad) {
            try {
                InspectPath.normalize(b);
                T.ok(false, "refuse path " + escape(b));
            } catch (InspectPath.InspectError e) {
                T.ok(InspectPath.PATH_INVALID.equals(e.code), "refuse path " + escape(b));
            }
        }
        T.eq(InspectPath.normalize("js/app.js"), "js/app.js", "normal path kept");
        T.eq(InspectPath.normalize("index.html"), "index.html", "root file kept");
        T.ok(longPathRefused(), "path over 512 chars refused");

        // ---- MIME: text only, binary and unknown refused (returns null) ----
        T.eq(InspectPath.textMimeFor("js/app.js"), "text/javascript", "js is text");
        T.eq(InspectPath.textMimeFor("index.html"), "text/html", "html is text");
        T.eq(InspectPath.textMimeFor("a/b.json"), "application/json", "json is text");
        T.eq(InspectPath.textMimeFor("room/door-strip-8.webp"), null, "webp is binary, refused");
        T.eq(InspectPath.textMimeFor("NINO.apk"), null, "apk is binary, refused");
        T.eq(InspectPath.textMimeFor("keystore.jks"), null, "keystore is refused");
        T.eq(InspectPath.textMimeFor("noext"), null, "no extension refused");
        T.eq(InspectPath.textMimeFor("dir.d/noext"), null, "dot in directory does not count as extension");

        // ---- decode: empty is OK, invalid UTF-8 is binary ----
        T.eq(InspectPath.decodeText(new byte[0]), "", "empty file gives empty content");
        T.eq(InspectPath.decodeText("สวัสดี".getBytes(StandardCharsets.UTF_8)), "สวัสดี", "utf-8 text round-trips");
        try {
            InspectPath.decodeText(new byte[] {(byte) 0xff, (byte) 0xfe, 0x00});
            T.ok(false, "invalid utf-8 refused");
        } catch (InspectPath.InspectError e) {
            T.ok(InspectPath.BINARY_UNSUPPORTED.equals(e.code), "invalid utf-8 refused as binary");
        }

        // ---- size cap: checked before anything is returned ----
        try {
            InspectPath.decodeText(new byte[InspectPath.MAX_READ_BYTES + 1]);
            T.ok(false, "over cap refused");
        } catch (InspectPath.InspectError e) {
            T.ok(InspectPath.FILE_TOO_LARGE.equals(e.code), "over cap refused as too large");
        }
    }

    private static boolean longPathRefused() {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < 600; i++) sb.append('a');
        try {
            InspectPath.normalize(sb.toString());
            return false;
        } catch (InspectPath.InspectError e) {
            return InspectPath.PATH_INVALID.equals(e.code);
        }
    }

    private static String escape(String s) {
        return s.replace("\u0000", "\\0").replace("\n", "\\n");
    }
}
