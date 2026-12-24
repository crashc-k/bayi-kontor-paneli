package com.bayikontor.panel;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;
import java.io.File;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Önceki oturumdan kalan paylaşım dosyaları (mali veri) açılışta silinir.
        if (savedInstanceState == null) deleteTree(new File(getCacheDir(), "paylasim"));
        registerPlugin(YazdirPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }

    private static void deleteTree(File file) {
        File[] children = file.listFiles();
        if (children != null) for (File child : children) deleteTree(child);
        file.delete();
    }
}
