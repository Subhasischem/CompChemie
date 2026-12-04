package com.compchemie.studio;

import android.app.Activity;
import android.content.Intent;
import android.content.ActivityNotFoundException;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.WindowInsets;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;
import androidx.browser.customtabs.CustomTabsIntent;
import androidx.browser.customtabs.CustomTabColorSchemeParams;

public final class MainActivity extends Activity {
    private static final String ROOT = "https://subhasischem.github.io/CompChemie/";
    private static final int BG=Color.rgb(16,25,35), INK=Color.rgb(235,245,249), TEAL=Color.rgb(79,208,193);
    private int dp(int x){ return Math.round(x*getResources().getDisplayMetrics().density); }
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        ScrollView scroll=new ScrollView(this); scroll.setFillViewport(true); scroll.setBackgroundColor(BG);
        LinearLayout column=new LinearLayout(this); column.setOrientation(LinearLayout.VERTICAL); column.setPadding(dp(20),dp(22),dp(20),dp(24)); scroll.addView(column);
        if(Build.VERSION.SDK_INT>=35)scroll.setOnApplyWindowInsetsListener((view,insets)->{
            android.graphics.Insets bars=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout());
            view.setPadding(bars.left,bars.top,bars.right,bars.bottom); return insets;
        });
        setContentView(scroll); scroll.requestApplyInsets();
        ImageView logo=new ImageView(this); logo.setImageResource(R.drawable.compchemie_icon); logo.setContentDescription("CompChemie"); LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(dp(84),dp(84));lp.gravity=Gravity.CENTER_HORIZONTAL;column.addView(logo,lp);
        text(column,"CompChemie Studio",28,true);
        text(column,"Chemistry learning • Android preview",16,false);
        text(column,"The full platform opens in your browser. Use the same browser and profile as your existing CompChemie installation to access its saved learning records and offline downloads.",16,false);
        button(column,"Open CompChemie", "index.html",false);
        button(column,"Offline download manager","pwa.html",false);
        button(column,"Open classroom","classroom.html",false);
        button(column,"Virtual chemistry laboratory","lab.html",false);
        button(column,"Offline intelligence studio","offline.html",false);
        button(column,"Open full browser (printing / PDF)","index.html",true);
        text(column,"Offline access requires an initial online visit and cached materials. Online accounts, classrooms and AI still require internet. This preview does not contain a separate offline question database.",14,false);
        text(column,"Android preview 1.7.4 • No native access to passwords, learning records or API keys.",14,false);
    }
    private void text(LinearLayout parent,String value,int size,boolean bold){
        TextView t=new TextView(this);t.setText(value);t.setTextSize(size);t.setTextColor(INK);if(bold)t.setTypeface(null,android.graphics.Typeface.BOLD);t.setPadding(0,dp(8),0,dp(10));parent.addView(t);
    }
    private void button(LinearLayout parent,String label,String path,boolean fullBrowser){
        Button b=new Button(this);b.setText(label);b.setAllCaps(false);b.setTextSize(16);b.setMinHeight(dp(52));b.setTextColor(BG);b.setBackgroundTintList(android.content.res.ColorStateList.valueOf(TEAL));LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(-1,-2);p.bottomMargin=dp(8);parent.addView(b,p);b.setOnClickListener(v->open(path,fullBrowser));
    }
    private void open(String path,boolean fullBrowser){
        Uri url=Uri.parse(ROOT+path);
        if(!fullBrowser){
            try{
                CustomTabsIntent tab=new CustomTabsIntent.Builder().setShowTitle(true).setDefaultColorSchemeParams(new CustomTabColorSchemeParams.Builder().setToolbarColor(Color.rgb(18,58,80)).build()).build();
                tab.launchUrl(this,url);return;
            }catch(ActivityNotFoundException ignored){}
        }
        try{startActivity(new Intent(Intent.ACTION_VIEW,url).addCategory(Intent.CATEGORY_BROWSABLE));}
        catch(ActivityNotFoundException e){Toast.makeText(this,"Install or enable an HTTPS-capable browser.",Toast.LENGTH_LONG).show();}
    }
}
