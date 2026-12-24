package com.bayikontor.panel;

import android.app.Activity;
import android.content.Context;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.Handler;
import android.os.Looper;
import android.os.ParcelFileDescriptor;
import android.print.PageRange;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintJob;
import android.print.PrintManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

// Açık sayfayı Android sistem yazdırma ekranına verir (PDF olarak kaydetme de oradadır).
@CapacitorPlugin(name = "Yazdir")
public class YazdirPlugin extends Plugin {

    private boolean busy = false;

    @PluginMethod
    public void print(PluginCall call) {
        String name = call.getString("name", "Belge");
        Activity activity = getActivity();
        activity.runOnUiThread(() -> {
            if (busy) {
                call.reject("Yazdırma ekranı zaten açık");
                return;
            }
            try {
                PrintManager manager = (PrintManager) activity.getSystemService(Context.PRINT_SERVICE);
                PrintDocumentAdapter page = getBridge().getWebView().createPrintDocumentAdapter(name);
                PrintJob[] job = new PrintJob[1];
                busy = true;
                job[0] = manager.print(name, new PrintDocumentAdapter() {
                    @Override
                    public void onStart() {
                        page.onStart();
                    }

                    @Override
                    public void onLayout(PrintAttributes before, PrintAttributes after, CancellationSignal signal, LayoutResultCallback callback, Bundle extras) {
                        page.onLayout(before, after, signal, callback, extras);
                    }

                    @Override
                    public void onWrite(PageRange[] pages, ParcelFileDescriptor destination, CancellationSignal signal, WriteResultCallback callback) {
                        page.onWrite(pages, destination, signal, callback);
                    }

                    // Yazdırma ekranı kapandı: sayfa ancak şimdi eski haline dönebilir.
                    @Override
                    public void onFinish() {
                        page.onFinish();
                        report(call, job[0], 10);
                    }
                }, new PrintAttributes.Builder().build());
            } catch (Exception e) {
                busy = false;
                call.reject("Yazdırma ekranı açılamadı", e);
            }
        });
    }

    // İş durumu ekran kapandıktan biraz sonra netleşebilir.
    private void report(PluginCall call, PrintJob job, int tries) {
        if (job != null && job.getInfo().getState() == android.print.PrintJobInfo.STATE_CREATED && tries > 0) {
            new Handler(Looper.getMainLooper()).postDelayed(() -> report(call, job, tries - 1), 200);
            return;
        }
        busy = false;
        if (job != null && job.isFailed()) {
            call.reject("Yazdırma başarısız");
            return;
        }
        String status = "unknown";
        if (job != null && job.isCancelled()) status = "cancelled";
        else if (job != null && (job.isQueued() || job.isStarted() || job.isBlocked() || job.isCompleted())) status = "sent";
        JSObject result = new JSObject();
        result.put("status", status);
        call.resolve(result);
    }
}
