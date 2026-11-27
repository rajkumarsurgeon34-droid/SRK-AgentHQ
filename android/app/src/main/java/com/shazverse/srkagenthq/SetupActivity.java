package com.shazverse.srkagenthq;

import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.ProgressBar;
import android.widget.TextView;

/** First screen: enter or find the laptop's AgentHQ address. */
public class SetupActivity extends Activity {
    static final String PREFS = "srk_agenthq";
    static final String KEY_URL = "server_url";

    private EditText urlField;
    private TextView status;
    private ProgressBar progress;
    private Button connect, scan;
    private final Handler ui = new Handler(Looper.getMainLooper());

    static SharedPreferences prefs(Activity a) {
        return a.getSharedPreferences(PREFS, MODE_PRIVATE);
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        boolean changing = getIntent().getBooleanExtra("change", false);
        String saved = prefs(this).getString(KEY_URL, null);
        if (saved != null && !changing) {
            openMain();
            return;
        }
        setContentView(R.layout.activity_setup);
        urlField = findViewById(R.id.serverUrl);
        status = findViewById(R.id.status);
        progress = findViewById(R.id.progress);
        connect = findViewById(R.id.connect);
        scan = findViewById(R.id.scan);
        if (saved != null) urlField.setText(saved);

        connect.setOnClickListener(v -> tryConnect(ServerCheck.normalize(urlField.getText().toString())));
        scan.setOnClickListener(v -> runScan());
    }

    private void busy(boolean on, String message) {
        progress.setVisibility(on ? View.VISIBLE : View.GONE);
        connect.setEnabled(!on);
        scan.setEnabled(!on);
        status.setText(message);
    }

    private void tryConnect(String url) {
        if (url.isEmpty()) {
            status.setText("Enter the address shown on your laptop, e.g. 192.168.1.10:3100");
            return;
        }
        busy(true, "Connecting to " + url + " …");
        new Thread(() -> {
            boolean ok = ServerCheck.isAgentHq(url, 4000);
            ui.post(() -> {
                if (ok) {
                    prefs(this).edit().putString(KEY_URL, url).apply();
                    busy(false, "Connected");
                    openMain();
                } else {
                    busy(false, "Couldn't reach SRK AgentHQ at " + url + ".\n\nCheck: laptop app is open, Phone access is ON, both on the same Wi-Fi, and Windows Firewall allows it.");
                }
            });
        }).start();
    }

    private void runScan() {
        busy(true, "Searching your Wi-Fi for SRK AgentHQ …");
        new Thread(() -> {
            String found = ServerCheck.scan();
            ui.post(() -> {
                if (found != null) {
                    urlField.setText(found);
                    tryConnect(found);
                } else {
                    busy(false, "Not found. Make sure Phone access is ON in the laptop app, then type the address it shows.");
                }
            });
        }).start();
    }

    private void openMain() {
        startActivity(new Intent(this, MainActivity.class));
        finish();
    }
}
