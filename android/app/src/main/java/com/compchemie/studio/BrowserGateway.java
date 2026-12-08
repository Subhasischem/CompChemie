package com.compchemie.studio;
import android.app.Activity;
import android.content.Intent;
import android.content.ActivityNotFoundException;
import android.net.Uri;
import android.widget.Toast;
import androidx.browser.customtabs.CustomTabsIntent;
import androidx.browser.customtabs.CustomTabColorSchemeParams;
final class BrowserGateway {
 static final String ROOT="https://subhasischem.github.io/CompChemie/";
 static void open(Activity a,String page,boolean full){
  if(!java.util.Arrays.asList("index.html","pwa.html","classroom.html","lab.html","offline.html","worksheet.html","exam.html","account.html").contains(page))throw new IllegalArgumentException("Unknown workspace");
  Uri uri=Uri.parse(ROOT+page);
  if(!full)try{
   new CustomTabsIntent.Builder().setShowTitle(true).setUrlBarHidingEnabled(true).setDefaultColorSchemeParams(new CustomTabColorSchemeParams.Builder().setToolbarColor(0xff123a50).build()).build().launchUrl(a,uri);return;
  }catch(ActivityNotFoundException ignored){}
  launch(a,new Intent(Intent.ACTION_VIEW,uri).addCategory(Intent.CATEGORY_BROWSABLE));
 }
 static void updates(Activity a){launch(a,new Intent(Intent.ACTION_VIEW,Uri.parse("https://github.com/Subhasischem/CompChemie/releases")));}
 static void launch(Activity a,Intent i){try{a.startActivity(i);}catch(ActivityNotFoundException e){Toast.makeText(a,"No compatible application installed.",Toast.LENGTH_LONG).show();}}
}