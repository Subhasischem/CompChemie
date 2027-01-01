package com.compchemie.studio;

import android.content.Context;
import android.content.pm.PackageManager;

/** Read the installed package's version rather than a UI or release constant. */
final class InstalledVersion {
 static String name(Context context) {
  try {
   String value = context.getPackageManager().getPackageInfo(context.getPackageName(), 0).versionName;
   return value == null || value.isEmpty() ? "unknown" : value;
  } catch (PackageManager.NameNotFoundException e) {
   return "unknown";
  }
 }
 private InstalledVersion() {}
}
