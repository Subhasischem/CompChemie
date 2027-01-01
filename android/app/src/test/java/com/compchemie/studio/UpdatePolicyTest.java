package com.compchemie.studio;
import org.junit.Test;
import static org.junit.Assert.*;
import java.util.Set;
import java.net.URI;
public class UpdatePolicyTest {
 private Set<String> assets(String version){return Set.of("CompChemie-Studio-"+version+"-release.apk","SHA256SUMS.txt","signature.txt");}
 @Test public void versionParsing(){assertEquals(0,UpdatePolicy.compare("1.7.9","1.7.9"));assertTrue(UpdatePolicy.compare("1.7.10","1.7.9")>0);assertTrue(UpdatePolicy.compare("1.10.0","1.9.99")>0);assertTrue(UpdatePolicy.compare("100.0.0","99.99.99")>0);}
 @Test public void malformedTags(){for(String s:new String[]{null,"","v1.7.8","android-v1.7.8-beta","android-v1.07.8","android-v1.7.8/evil","android-v1.7.8+build","android-v1.7"})assertThrows(IllegalArgumentException.class,()->UpdatePolicy.newer(s,"1.7.9",false,false,assets("1.7.9")));}
 @Test public void newerAccepted(){assertTrue(UpdatePolicy.newer("android-v1.7.9","1.7.8",false,false,assets("1.7.9")));assertTrue(UpdatePolicy.newer("android-v2.0.0","1.7.8",false,false,assets("2.0.0")));}
 @Test public void sameVersionNotUpdate(){assertFalse(UpdatePolicy.newer("android-v1.7.8","1.7.8",false,false,assets("1.7.8")));}
 @Test public void downgradeNotUpdate(){assertFalse(UpdatePolicy.newer("android-v1.7.7","1.7.8",false,false,assets("1.7.7")));}
 @Test public void draftRejected(){assertThrows(IllegalArgumentException.class,()->UpdatePolicy.newer("android-v1.7.9","1.7.8",true,false,assets("1.7.9")));}
 @Test public void prereleaseRejected(){assertThrows(IllegalArgumentException.class,()->UpdatePolicy.newer("android-v1.7.9","1.7.8",false,true,assets("1.7.9")));}
 @Test public void missingChecksumRejected(){assertThrows(IllegalArgumentException.class,()->UpdatePolicy.newer("android-v1.7.9","1.7.8",false,false,Set.of("CompChemie-Studio-1.7.9-release.apk","signature.txt")));}
 @Test public void missingSignatureRejected(){assertThrows(IllegalArgumentException.class,()->UpdatePolicy.newer("android-v1.7.9","1.7.8",false,false,Set.of("CompChemie-Studio-1.7.9-release.apk","SHA256SUMS.txt")));}
 @Test public void wrongApkRejected(){assertThrows(IllegalArgumentException.class,()->UpdatePolicy.newer("android-v1.7.9","1.7.8",false,false,assets("1.7.8")));assertThrows(IllegalArgumentException.class,()->UpdatePolicy.newer("android-v1.7.9","1.7.8",false,false,Set.of("CompChemie-Studio-1.7.9-debug.apk","SHA256SUMS.txt","signature.txt")));}
 @Test public void malformedReleaseRejected(){assertThrows(IllegalArgumentException.class,()->UpdatePolicy.newer("invalid","1.7.8",false,false,assets("1.7.9")));assertThrows(IllegalArgumentException.class,()->UpdatePolicy.newer("android-v1.7.9","1.7.8",false,false,null));}
 @Test public void futureVersions(){assertTrue(UpdatePolicy.newer("android-v1.7.10","1.7.9",false,false,assets("1.7.10")));assertTrue(UpdatePolicy.newer("android-v1.8.0","1.7.99",false,false,assets("1.8.0")));assertFalse(UpdatePolicy.newer("android-v1.7.9","1.7.10",false,false,assets("1.7.9")));assertFalse(UpdatePolicy.newer("android-v1.7.10","1.7.10",false,false,assets("1.7.10")));}
 @Test public void invalidInstalledVersionFailsClosed(){assertThrows(IllegalArgumentException.class,()->UpdatePolicy.newer("android-v1.7.10","unknown",false,false,assets("1.7.10")));}
 @Test public void numericComponentsDoNotCollide(){assertTrue(UpdatePolicy.compare("1.7.10","1.7.9")>0);assertTrue(UpdatePolicy.compare("1.8.0","1.7.10")>0);assertTrue(UpdatePolicy.compare("1.99999999999999999999.0","1.10.0")>0);}
 @Test public void officialEndpointsFixed(){assertEquals("https://github.com/Subhasischem/CompChemie/releases",UpdatePolicy.RELEASES_URL);assertEquals("https://api.github.com/repos/Subhasischem/CompChemie/releases/latest",UpdatePolicy.API_URL);assertEquals("https",URI.create(UpdatePolicy.RELEASES_URL).getScheme());assertNull(URI.create(UpdatePolicy.RELEASES_URL).getUserInfo());}
 @Test public void official180Upgrade(){
  assertTrue(UpdatePolicy.newer("android-v1.8.0","1.7.9",false,false,assets("1.8.0")));
  assertFalse(UpdatePolicy.newer("android-v1.8.0","1.8.0",false,false,assets("1.8.0")));
  assertFalse(UpdatePolicy.newer("android-v1.7.9","1.8.0",false,false,assets("1.7.9")));
 }
}
