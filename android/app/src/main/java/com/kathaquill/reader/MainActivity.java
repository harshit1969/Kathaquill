package com.kathaquill.reader;

import android.os.Bundle;
import android.graphics.Color;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        getWindow().setStatusBarColor(Color.TRANSPARENT);
        getWindow().setNavigationBarColor(Color.TRANSPARENT);
        WindowInsetsControllerCompat bars = new WindowInsetsControllerCompat(getWindow(), getWindow().getDecorView());
        bars.setAppearanceLightStatusBars(true);
        bars.setAppearanceLightNavigationBars(true);
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        WebView webView = getBridge() == null ? null : getBridge().getWebView();
        if (webView == null) {
            super.onBackPressed();
            return;
        }
        webView.evaluateJavascript(
            "typeof window.kathaquillHandleBack === 'function' ? window.kathaquillHandleBack() : false",
            handled -> {
                if ("false".equals(handled) || "null".equals(handled)) runOnUiThread(this::defaultBack);
            }
        );
    }

    @SuppressWarnings("deprecation")
    private void defaultBack() {
        MainActivity.super.onBackPressed();
    }
}
