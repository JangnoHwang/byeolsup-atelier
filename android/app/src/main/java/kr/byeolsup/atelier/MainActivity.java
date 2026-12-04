package kr.byeolsup.atelier;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // 앱 안에서 PDF·인쇄를 하기 위한 자체 기능 (AtelierPrintPlugin.java)
        registerPlugin(AtelierPrintPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }
}
