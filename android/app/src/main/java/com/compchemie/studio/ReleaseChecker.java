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
 private static final String API="https://api.github.com/repos/Subhasischem/CompChemie/releases/latest";
 private static final int CURRENT=178;
 static int code(String tag) {
  if(!tag.matches("android-v[0-9]{1,2}\\.[0-9]\\.[0-9]"))return -1;
  String[] p=tag.substring(9).split("\\.");
  return Integer.parseInt(p[0])*100+Integer.parseInt(p[1])*10+Integer.parseInt(p[2]);
 }
 static void check(Activity a,TextView status,boolean manual){
  if(!manual && System.currentTimeMillis()-a.getPreferences(0).getLong("releaseChecked",0)<86400000L){status.setText(a.getPreferences(0).getString("releaseStatus","Updates: check manually"));return;}
  status.setText("Checking official releases…");
  new Thread(()->{
   String message="Could not check updates. Try again online."; boolean newer=false;
   HttpsURLConnection c=null;
   try{
    c=(HttpsURLConnection)new URL(API).openConnection();c.setConnectTimeout(6000);c.setReadTimeout(6000);c.setInstanceFollowRedirects(false);c.setRequestProperty("Accept","application/vnd.github+json");c.setRequestProperty("User-Agent","CompChemie-Studio");
    if(c.getResponseCode()==404){message="No public release published yet.";}
    else if(c.getResponseCode()==200){
     ByteArrayOutputStream out=new ByteArrayOutputStream();try(InputStream in=c.getInputStream()){byte[] buf=new byte[4096];int n;while((n=in.read(buf))!=-1){if(out.size()+n>262144)throw new java.io.IOException("Response too large");out.write(buf,0,n);}}
     JSONObject j=new JSONObject(out.toString("UTF-8"));String tag=j.getString("tag_name");int v=code(tag);boolean apk=false,checksum=false,signature=false;JSONArray assets=j.getJSONArray("assets");
     for(int i=0;i<assets.length();i++){String name=assets.getJSONObject(i).getString("name");apk|=name.equals("CompChemie-Studio-"+tag.substring(Math.min(9,tag.length()))+"-release.apk");checksum|=name.equals("SHA256SUMS.txt");signature|=name.equals("signature.txt");}
     if(v<0||j.optBoolean("draft")||j.optBoolean("prerelease")||!apk||!checksum||!signature)throw new java.io.IOException("Unexpected release");
     newer=v>CURRENT;message=newer?"Update available: "+tag.substring(9):"No newer official release available.";
    }
   }catch(Exception ignored){}finally{if(c!=null)c.disconnect();}
   final String result=message;final boolean available=newer;
   a.runOnUiThread(()->{if(a.isFinishing()||a.isDestroyed())return;status.setText(result);
    if(!result.startsWith("Could not"))a.getPreferences(0).edit().putLong("releaseChecked",System.currentTimeMillis()).putString("releaseStatus",result).apply();
    if(manual&&available)new AlertDialog.Builder(a).setTitle("CompChemie update available").setMessage(result+"\nBack up your own learning records first. Install over the existing app; never uninstall to resolve a signature conflict.").setPositiveButton("Official releases",(d,w)->BrowserGateway.updates(a)).setNegativeButton("Later",null).show();
   });
  }).start();
 }
}
