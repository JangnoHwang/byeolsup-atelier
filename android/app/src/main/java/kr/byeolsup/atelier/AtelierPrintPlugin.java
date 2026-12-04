package kr.byeolsup.atelier;

import android.content.Context;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;
import android.print.PageRange;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.webkit.WebView;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * 안드로이드 앱 안에서는 window.print()가 아무 일도 하지 않는다.
 * 그래서 안드로이드 인쇄 창을 직접 연다. 인쇄 창에서 프린터를 "PDF로 저장"으로 고르면 PDF 파일이 된다.
 * 화면은 웹과 같은 인쇄용 스타일(@media print)로 그려진다.
 */
@CapacitorPlugin(name = "AtelierPrint")
public class AtelierPrintPlugin extends Plugin {

    @PluginMethod
    public void print(final PluginCall call) {
        final String name = call.getString("name", "byeolsup-atelier");
        getActivity().runOnUiThread(() -> {
            try {
                WebView webView = getBridge().getWebView();
                PrintManager printManager =
                    (PrintManager) getActivity().getSystemService(Context.PRINT_SERVICE);
                final PrintDocumentAdapter inner = webView.createPrintDocumentAdapter(name);
                // 인쇄 창이 닫힐 때(onFinish) 웹에 알려 준다 — 그때까지 인쇄용 화면을 그대로 둔다
                PrintDocumentAdapter wrapper = new PrintDocumentAdapter() {
                    @Override
                    public void onStart() {
                        inner.onStart();
                    }

                    @Override
                    public void onLayout(
                        PrintAttributes oldAttributes,
                        PrintAttributes newAttributes,
                        CancellationSignal cancellationSignal,
                        LayoutResultCallback callback,
                        Bundle extras
                    ) {
                        inner.onLayout(oldAttributes, newAttributes, cancellationSignal, callback, extras);
                    }

                    @Override
                    public void onWrite(
                        PageRange[] pages,
                        ParcelFileDescriptor destination,
                        CancellationSignal cancellationSignal,
                        WriteResultCallback callback
                    ) {
                        inner.onWrite(pages, destination, cancellationSignal, callback);
                    }

                    @Override
                    public void onFinish() {
                        inner.onFinish();
                        call.resolve();
                    }
                };
                printManager.print(name, wrapper, new PrintAttributes.Builder().build());
            } catch (Exception e) {
                call.reject("인쇄 창을 열지 못했어요: " + e.getMessage());
            }
        });
    }
}
