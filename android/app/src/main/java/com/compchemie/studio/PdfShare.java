package com.compchemie.studio;
import android.app.Activity;
import android.content.Intent;
import android.content.ClipData;
import android.net.Uri;
import android.widget.Toast;
final class PdfShare {
 static final int PICK=41;
 static void pick(Activity a){
  Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("application/pdf").addCategory(Intent.CATEGORY_OPENABLE);
  try{a.startActivityForResult(i,PICK);}catch(android.content.ActivityNotFoundException e){Toast.makeText(a,"No document picker available.",Toast.LENGTH_LONG).show();}
 }
 static void share(Activity a,Uri u){
  if(u==null||!"content".equals(u.getScheme()))return;
  Intent i=new Intent(Intent.ACTION_SEND).setType("application/pdf").putExtra(Intent.EXTRA_STREAM,u);
  i.setClipData(ClipData.newRawUri("PDF",u));i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
  BrowserGateway.launch(a,Intent.createChooser(i,"Share saved PDF"));
 }
}