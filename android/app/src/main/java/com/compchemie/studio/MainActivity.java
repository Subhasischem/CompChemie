package com.compchemie.studio;
import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.os.Build;
import android.view.Gravity;
import android.view.WindowInsets;
import android.widget.*;
public final class MainActivity extends Activity {
 private static final int BG=0xff101923, CARD=0xff182a38, INK=0xffeef5fa, MUTED=0xffb4c8d6, TEAL=0xff55d4c5;
 private int dp(int x){return Math.round(x*getResources().getDisplayMetrics().density);}
 private GradientDrawable surface(int color,int radius){GradientDrawable d=new GradientDrawable();d.setColor(color);d.setCornerRadius(dp(radius));return d;}
 private void label(LinearLayout p,String s,int size,int color,boolean bold){TextView t=new TextView(this);t.setText(s);t.setTextSize(size);t.setTextColor(color);if(bold)t.setTypeface(null,Typeface.BOLD);t.setPadding(0,dp(4),0,dp(6));p.addView(t);}
 private LinearLayout card(LinearLayout p){LinearLayout l=new LinearLayout(this);l.setOrientation(LinearLayout.VERTICAL);l.setPadding(dp(16),dp(14),dp(16),dp(14));l.setBackground(surface(CARD,18));LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,-2);lp.bottomMargin=dp(12);p.addView(l,lp);return l;}
 private void button(LinearLayout p,String s,Runnable action,boolean primary){Button b=new Button(this);b.setAllCaps(false);b.setText(s);b.setTextSize(16);b.setTextColor(primary?BG:INK);b.setBackground(surface(primary?TEAL:0xff264354,12));b.setMinHeight(dp(52));b.setPadding(dp(12),dp(10),dp(12),dp(10));LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,-2);lp.topMargin=dp(8);p.addView(b,lp);b.setOnClickListener(v->action.run());}
 @Override public void onCreate(Bundle state){super.onCreate(state);
 ScrollView scroll=new ScrollView(this);scroll.setFillViewport(true);scroll.setBackgroundColor(BG);
 LinearLayout col=new LinearLayout(this);col.setOrientation(LinearLayout.VERTICAL);col.setPadding(dp(18),dp(18),dp(18),dp(20));scroll.addView(col);
 if(Build.VERSION.SDK_INT>=35)scroll.setOnApplyWindowInsetsListener((v,i)->{android.graphics.Insets b=i.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout());v.setPadding(b.left,b.top,b.right,b.bottom);return i;});
 setContentView(scroll);scroll.requestApplyInsets();
 LinearLayout hero=card(col);ImageView logo=new ImageView(this);logo.setImageResource(R.drawable.compchemie_icon);logo.setContentDescription("CompChemie");LinearLayout.LayoutParams il=new LinearLayout.LayoutParams(dp(72),dp(72));il.gravity=Gravity.START;hero.addView(logo,il);
 label(hero,"COMPCHEMIE / STUDIO",13,TEAL,true);label(hero,"Your learning workspace",27,INK,true);label(hero,"Study, practise and teach · Android "+InstalledVersion.name(this),15,MUTED,false);
 button(hero,"Open CompChemie",()->BrowserGateway.open(this,"index.html",false),true);
 button(hero,"My scheduled classes",()->BrowserGateway.open(this,StudioPages.LESSONS,false),false);
 LinearLayout live=card(col);
 label(live,"Live classes",21,INK,true);
 label(live,"School batches by board · Classes 6–12",15,MUTED,false);
 button(live,"School subjects and seats",()->BrowserGateway.open(this,StudioPages.SCHOOL,false),false);
 label(live,"NEET and JEE · Classes 11 and 12 · All boards",15,MUTED,false);
 button(live,"NEET and JEE batches",()->BrowserGateway.open(this,StudioPages.EXAMS,false),false);
 button(live,"Alerts, attendance and receipts",()->BrowserGateway.open(this,StudioPages.ACCOUNT,false),false);
 LinearLayout learn=card(col);label(learn,"Learning tools",21,INK,true);
 button(learn,"Worksheet maker / print PDF",()->BrowserGateway.open(this,"worksheet.html",true),false);
 button(learn,"Examination centre",()->BrowserGateway.open(this,"exam.html",false),false);
 button(learn,"Virtual chemistry laboratory",()->BrowserGateway.open(this,"lab.html",false),false);
 button(learn,"Offline intelligence studio",()->BrowserGateway.open(this,"offline.html",false),false);
 LinearLayout manage=card(col);label(manage,"Classroom & offline",21,INK,true);
 button(manage,"Teacher account and availability",()->BrowserGateway.open(this,StudioPages.TEACHER,false),false);
 button(manage,"Admin Studio",()->BrowserGateway.open(this,StudioPages.ADMIN,false),false);
 button(manage,"Classroom studio",()->BrowserGateway.open(this,"classroom.html",false),false);
 button(manage,"Offline download manager",()->BrowserGateway.open(this,"pwa.html",false),false);
 button(manage,"Account and backup",()->BrowserGateway.open(this,"account.html",false),false);
 label(manage,"Use the same browser and profile for cached chapters and existing learning data. Internet is needed for first-time downloads and cloud services.",14,MUTED,false);
 LinearLayout docs=card(col);label(docs,"Documents & updates",21,INK,true);
 button(docs,"Contact support",()->BrowserGateway.open(this,StudioPages.SUPPORT,false),false);
 button(docs,"Share a saved PDF",()->PdfShare.pick(this),false);
 button(docs,"Open full browser",()->BrowserGateway.open(this,"index.html",true),false);
 TextView updateStatus=new TextView(this);updateStatus.setTextColor(MUTED);updateStatus.setText("Updates: not checked");docs.addView(updateStatus);
 button(docs,"Check for updates",()->ReleaseChecker.check(this,updateStatus,true),false);
 button(docs,"Official downloads and release notes",()->BrowserGateway.updates(this),false);
 ReleaseChecker.check(this,updateStatus,false);
 label(docs,"Save PDFs using the browser print menu, then select the saved document to share. Back returns from the browser to this launcher. Install updates manually from the official release page.",14,MUTED,false);
 label(col,"Browser-hosted Android edition • No native access to passwords or learning records.",13,MUTED,false);
 }
 @Override protected void onActivityResult(int request,int result,Intent data){super.onActivityResult(request,result,data);if(request==PdfShare.PICK&&result==RESULT_OK&&data!=null)PdfShare.share(this,data.getData());}
}
