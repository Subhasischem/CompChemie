package com.compchemie.studio;
import android.app.Activity;
import android.app.AlertDialog;
import android.widget.TextView;
import org.json.JSONObject;
import org.json.JSONArray;
import java.net.URL;
import javax.net.ssl.HttpsURLConnection;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;

final class ReleaseChecker {
 private static final String API=UpdatePolicy.API_URL;
 static void check(Activity a,TextView status,boolean manual){
  final String current=InstalledVersion.name(a);
  if(!manual && current.equals(a.getPreferences(0).getString("releaseCheckedVersion","")) && System.currentTimeMillis()-a.getPreferences(0).getLong("releaseChecked",0)<86400000L){status.setText(a.getPreferences(0).getString("releaseStatus","Updates: check manually"));return;}
  status.setText("Checking official releases…");
  new Thread(()->{
   String message="Could not check updates. Try again online."; boolean newer=false;
   HttpsURLConnection c=null;
   try{
    c=(HttpsURLConnection)new URL(API).openConnection();c.setConnectTimeout(6000);c.setReadTimeout(6000);c.setInstanceFollowRedirects(false);c.setRequestProperty("Accept","application/vnd.github+json");c.setRequestProperty("User-Agent","CompChemie-Studio");
    if(c.getResponseCode()==404){message="No public release published yet.";}
    else if(c.getResponseCode()==200){
     ByteArrayOutputStream out=new ByteArrayOutputStream();try(InputStream in=c.getInputStream()){byte[] buf=new byte[4096];int n;while((n=in.read(buf))!=-1){if(out.size()+n>262144)throw new java.io.IOException("Response too large");out.write(buf,0,n);}}
     JSONObject j=new JSONObject(out.toString("UTF-8"));String tag=j.getString("tag_name");java.util.Set<String> names=new java.util.HashSet<>();JSONArray assets=j.getJSONArray("assets");
     for(int i=0;i<assets.length();i++)names.add(assets.getJSONObject(i).getString("name"));
     newer=UpdatePolicy.newer(tag,current,j.optBoolean("draft"),j.optBoolean("prerelease"),names);message=newer?"Update available: "+tag.substring(9):"No newer official release available.";
    }
   }catch(Exception ignored){}finally{if(c!=null)c.disconnect();}
   final String result=message;final boolean available=newer;
   a.runOnUiThread(()->{if(a.isFinishing()||a.isDestroyed())return;status.setText(result);
    if(!result.startsWith("Could not"))a.getPreferences(0).edit().putString("releaseCheckedVersion",current).putLong("releaseChecked",System.currentTimeMillis()).putString("releaseStatus",result).apply();
    if(manual&&available)new AlertDialog.Builder(a).setTitle("CompChemie update available").setMessage(result+"\nBack up your own learning records first. Install over the existing app; never uninstall to resolve a signature conflict.").setPositiveButton("Official releases",(d,w)->BrowserGateway.updates(a)).setNegativeButton("Later",null).show();
   });
  }).start();
 }
}
