package in.zeromoonlabs.crayonpdf;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.widget.Toast;

/**
 * Hands the site the files this app is opened with, each time in a window of its own (documentLaunchMode).
 *
 * There are two ways to hand over a file. Sharing works in every browser that can run this app, but the site has to
 * be saved on the phone first: only then can its service worker catch the file, which would otherwise be sent to the
 * web host. File handling never touches the network, but only newer browsers have it. So files are shared, except in
 * the first moments after installing.
 */
public class FileActivity extends OpenActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        Intent intent = getIntent();
        Uri file = intent.getData();
        boolean opening = Intent.ACTION_VIEW.equals(intent.getAction()) && file != null;
        if (isSetUp()) {
            if (opening) {
                // setType also clears the file's address, which would be taken for a web page.
                Intent shared = new Intent(intent).setAction(Intent.ACTION_SEND).setType("application/pdf");
                shared.putExtra(Intent.EXTRA_STREAM, file);
                setIntent(shared);
            }
        } else {
            if (!opening) setIntent(new Intent(Intent.ACTION_MAIN).addFlags(intent.getFlags()));
            Toast.makeText(getApplicationContext(), R.string.first_time, Toast.LENGTH_LONG).show();
        }
        // The library restarts an activity that has the "new document" flag, to get it a task of its own. Android sets
        // that flag on every start of this one, so without this it would restart for ever. It has its own task already.
        if (isTaskRoot()) {
            int flags = getIntent().getFlags() & ~Intent.FLAG_ACTIVITY_NEW_DOCUMENT;
            getIntent().setFlags(flags | Intent.FLAG_ACTIVITY_NEW_TASK);
        }
        super.onCreate(savedInstanceState);
    }
}
