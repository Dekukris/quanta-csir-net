package in.zeromoonlabs.crayonpdf;

import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.Environment;
import android.os.ParcelFileDescriptor;
import android.print.PageRange;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintDocumentInfo;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.widget.Toast;

import androidx.core.content.FileProvider;

import org.json.JSONArray;
import org.json.JSONException;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.UUID;

/**
 * window.CrayonApp in the page; src/lib/android.ts is the other side. A file is written in pieces with begin() and
 * append(), and then saved, shared, opened or printed. Only the app's own page is ever loaded, so only it can call these.
 */
class Bridge {
    private static final long DAY = 86_400_000;
    private final OpenActivity app;
    private final File folder;
    private File savingAs;

    Bridge(OpenActivity app) {
        this.app = app;
        folder = new File(app.getCacheDir(), "out");
        new Thread(this::tidy).start();
    }

    /** Another app may still be reading what was shared with it, so copies stay for a day. */
    private void tidy() {
        File[] old = folder.listFiles();
        if (old == null) return;
        for (File one : old) {
            if (System.currentTimeMillis() - one.lastModified() < DAY) continue;
            File[] inside = one.listFiles();
            if (inside != null) for (File file : inside) file.delete();
            one.delete();
        }
    }

    /** Starts a file and returns its id, or nothing if there's no room. */
    @JavascriptInterface
    public String begin(String name) {
        String safe = name.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_").replaceFirst("^\\.+", "_");
        if (safe.isEmpty()) safe = "file";
        String id = UUID.randomUUID().toString();
        File file = new File(new File(folder, id), safe);
        try {
            return file.getParentFile().mkdirs() && file.createNewFile() ? id : "";
        } catch (IOException e) {
            return "";
        }
    }

    @JavascriptInterface
    public boolean append(String id, String base64) {
        try (OutputStream out = new FileOutputStream(find(id), true)) {
            out.write(Base64.decode(base64, Base64.DEFAULT));
            return true;
        } catch (IOException | RuntimeException e) {
            return false;
        }
    }

    private File find(String id) {
        File[] inside = new File(folder, UUID.fromString(id).toString()).listFiles();
        if (inside == null || inside.length != 1) throw new IllegalArgumentException("No such file");
        return inside[0];
    }

    private Uri address(File file) {
        return FileProvider.getUriForFile(app, app.getPackageName() + ".files", file);
    }

    // ---- What to do with it ----

    /** Straight into Downloads. Android 9 and older ask where instead, because that needs no permission. */
    @JavascriptInterface
    public boolean save(String id, String type) {
        File file = find(id);
        String kind = type.isEmpty() ? "application/octet-stream" : type;
        if (Build.VERSION.SDK_INT < 29) {
            app.runOnUiThread(() -> {
                savingAs = file;
                start(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(kind).putExtra(Intent.EXTRA_TITLE, file.getName()), OpenActivity.SAVE_AS);
            });
            return true;
        }
        ContentResolver files = app.getContentResolver();
        ContentValues about = new ContentValues();
        about.put(MediaStore.MediaColumns.DISPLAY_NAME, file.getName());
        about.put(MediaStore.MediaColumns.MIME_TYPE, kind);
        about.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
        about.put(MediaStore.MediaColumns.IS_PENDING, 1);
        Uri place = null;
        try {
            place = files.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, about);
            copy(file, place);
            about.clear();
            about.put(MediaStore.MediaColumns.IS_PENDING, 0);
            files.update(place, about, null, null);
        } catch (IOException | RuntimeException e) {
            if (place != null) files.delete(place, null, null);
            say(R.string.not_saved);
            return false;
        }
        say(R.string.saved);
        return true;
    }

    void saveTo(Uri place) {
        File file = savingAs;
        savingAs = null;
        if (place == null || file == null) return;
        new Thread(() -> {
            try {
                copy(file, place);
                say(R.string.saved);
            } catch (IOException | RuntimeException e) {
                say(R.string.not_saved);
            }
        }).start();
    }

    private void copy(File from, Uri to) throws IOException {
        if (to == null) throw new IOException("Nowhere to save");
        try (InputStream in = new FileInputStream(from); OutputStream out = app.getContentResolver().openOutputStream(to, "w")) {
            if (out == null) throw new IOException("Can't write");
            pour(in, out);
        }
    }

    private static void pour(InputStream in, OutputStream out) throws IOException {
        byte[] piece = new byte[65536];
        for (int n; (n = in.read(piece)) > 0; ) out.write(piece, 0, n);
    }

    /** ids is a JSON list. */
    @JavascriptInterface
    public boolean share(String ids, String type) {
        ArrayList<Uri> all = new ArrayList<>();
        try {
            JSONArray list = new JSONArray(ids);
            for (int i = 0; i < list.length(); i++) all.add(address(find(list.getString(i))));
        } catch (JSONException | RuntimeException e) {
            return false;
        }
        if (all.isEmpty()) return false;
        Intent send = new Intent(all.size() == 1 ? Intent.ACTION_SEND : Intent.ACTION_SEND_MULTIPLE).setType(type.isEmpty() ? "*/*" : type);
        if (all.size() == 1) send.putExtra(Intent.EXTRA_STREAM, all.get(0));
        else send.putParcelableArrayListExtra(Intent.EXTRA_STREAM, all);
        // This is what lets the other app read them.
        ClipData clip = ClipData.newRawUri(null, all.get(0));
        for (int i = 1; i < all.size(); i++) clip.addItem(new ClipData.Item(all.get(i)));
        send.setClipData(clip);
        send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        app.runOnUiThread(() -> start(Intent.createChooser(send, null), -1));
        return true;
    }

    @JavascriptInterface
    public boolean open(String id, String type) {
        Uri file = address(find(id));
        app.runOnUiThread(() -> start(new Intent(Intent.ACTION_VIEW).setDataAndType(file, type).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION), -1));
        return true;
    }

    @JavascriptInterface
    public boolean print(String id, String paper, boolean landscape) {
        File file = find(id);
        PrintAttributes.MediaSize size = paper.equals("letter") ? PrintAttributes.MediaSize.NA_LETTER : paper.equals("A3") ? PrintAttributes.MediaSize.ISO_A3
            : paper.equals("A5") ? PrintAttributes.MediaSize.ISO_A5 : paper.equals("legal") ? PrintAttributes.MediaSize.NA_LEGAL : PrintAttributes.MediaSize.ISO_A4;
        PrintAttributes wanted = new PrintAttributes.Builder().setMediaSize(landscape ? size.asLandscape() : size.asPortrait()).setMinMargins(PrintAttributes.Margins.NO_MARGINS).build();
        app.runOnUiThread(() -> {
            try {
                app.getSystemService(PrintManager.class).print(file.getName(), new Printed(file), wanted);
            } catch (RuntimeException e) { // no printing on this phone
                say(R.string.nothing_opens);
            }
        });
        return true;
    }

    /** Gives Android's print screen the PDF as it is. */
    private static class Printed extends PrintDocumentAdapter {
        private final File file;

        Printed(File file) {
            this.file = file;
        }

        @Override
        public void onLayout(PrintAttributes old, PrintAttributes now, CancellationSignal stop, LayoutResultCallback callback, Bundle extras) {
            callback.onLayoutFinished(new PrintDocumentInfo.Builder(file.getName()).setContentType(PrintDocumentInfo.CONTENT_TYPE_DOCUMENT).build(), false);
        }

        @Override
        public void onWrite(PageRange[] pages, ParcelFileDescriptor to, CancellationSignal stop, WriteResultCallback callback) {
            new Thread(() -> {
                try (InputStream in = new FileInputStream(file); OutputStream out = new FileOutputStream(to.getFileDescriptor())) {
                    pour(in, out);
                    callback.onWriteFinished(new PageRange[] {PageRange.ALL_PAGES});
                } catch (IOException e) {
                    callback.onWriteFailed(null);
                }
            }).start();
        }
    }

    // ---- The rest ----

    @JavascriptInterface
    public String incoming() {
        return app.describeIncoming();
    }

    @JavascriptInterface
    public void taken() {
        app.forgetIncoming();
    }

    @JavascriptInterface
    public void theme(boolean dark) {
        app.runOnUiThread(() -> app.setBars(dark));
    }

    @JavascriptInterface
    public void landscape(boolean on) {
        app.runOnUiThread(() -> app.setRequestedOrientation(on ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE : ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED));
    }

    @JavascriptInterface
    public void browse(String url) {
        app.runOnUiThread(() -> app.openOutside(Uri.parse(url)));
    }

    private void start(Intent intent, int request) {
        try {
            app.startActivityForResult(intent, request);
        } catch (ActivityNotFoundException e) {
            say(R.string.nothing_opens);
        }
    }

    /** Short messages about what the page was doing for the app. */
    @JavascriptInterface
    public void note(String what) {
        switch (what) {
            case "saving": say(R.string.saving); break;
            case "unread": say(R.string.not_read); break;
            default: say(R.string.no_room);
        }
    }

    private void say(int text) {
        app.runOnUiThread(() -> Toast.makeText(app, text, Toast.LENGTH_LONG).show());
    }
}
