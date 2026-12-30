package in.zeromoonlabs.crayonpdf;

/** Opens a file from another app, each one in a window of its own (documentLaunchMode). */
public class FileActivity extends OpenActivity {
    /** Back to the app the file came from. */
    @Override
    protected void leave() {
        finishAndRemoveTask();
    }
}
