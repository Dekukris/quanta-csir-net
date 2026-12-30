package in.zeromoonlabs.crayonpdf;

import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Bundle;

import com.google.androidbrowserhelper.trusted.LauncherActivity;

/** Shows the CrayonPDF site full screen in the phone's browser. */
public class OpenActivity extends LauncherActivity {
    /** Time for the site to save itself on the phone the first time. */
    private static final long SET_UP_MS = 20_000;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        isSetUp(); // Starts the clock.
        // Without an address, the library closes this again when a file is already open in another window.
        if (getIntent().getData() == null && !Intent.ACTION_SEND.equals(getIntent().getAction()) && !Intent.ACTION_SEND_MULTIPLE.equals(getIntent().getAction()))
            setIntent(new Intent(getIntent()).setData(Uri.parse(getString(R.string.site))));
        super.onCreate(savedInstanceState);
    }

    /** Whether the site has had time to save itself, so that its service worker can catch files. */
    protected boolean isSetUp() {
        SharedPreferences prefs = getSharedPreferences("setup", MODE_PRIVATE);
        long now = System.currentTimeMillis();
        long first = prefs.getLong("first", now);
        if (first == now) prefs.edit().putLong("first", now).apply();
        return now - first > SET_UP_MS;
    }
}
