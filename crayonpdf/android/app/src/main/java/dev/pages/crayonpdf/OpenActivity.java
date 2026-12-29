package dev.pages.crayonpdf;

import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Bundle;
import android.widget.Toast;

import com.google.androidbrowserhelper.trusted.LauncherActivity;

/**
 * Shows the CrayonPDF site full screen in the phone's browser, and hands it the files this app is opened with.
 *
 * There are two ways to hand over a file. Sharing works in every browser that can run this app, but the site has to
 * be saved on the phone first: only then can its service worker catch the file, which would otherwise be sent to the
 * web host. File handling never touches the network, but only newer browsers have it. So files are shared, except in
 * the first moments after installing.
 */
public class OpenActivity extends LauncherActivity {
    /** Time for the site to save itself on the phone the first time. */
    private static final long SET_UP_MS = 20_000;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        Intent intent = getIntent();
        String action = intent.getAction();
        Uri file = intent.getData();
        boolean opening = Intent.ACTION_VIEW.equals(action) && file != null;
        boolean sharing = Intent.ACTION_SEND.equals(action) || Intent.ACTION_SEND_MULTIPLE.equals(action);
        boolean ready = isSetUp(); // Also starts the clock, so it's asked every time.
        if (ready && opening) {
            // setType also clears the file's address, which would be taken for a web page.
            Intent shared = new Intent(intent).setAction(Intent.ACTION_SEND).setType("application/pdf");
            shared.putExtra(Intent.EXTRA_STREAM, file);
            setIntent(shared);
        } else if (!ready && (opening || sharing)) {
            if (sharing) setIntent(new Intent(Intent.ACTION_MAIN));
            Toast.makeText(getApplicationContext(), R.string.first_time, Toast.LENGTH_LONG).show();
        }
        super.onCreate(savedInstanceState);
    }

    private boolean isSetUp() {
        SharedPreferences prefs = getSharedPreferences("setup", MODE_PRIVATE);
        long now = System.currentTimeMillis();
        long first = prefs.getLong("first", now);
        if (first == now) prefs.edit().putLong("first", now).apply();
        return now - first > SET_UP_MS;
    }
}
