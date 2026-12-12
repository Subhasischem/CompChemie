package com.compchemie.studio;
import org.junit.Test;
import static org.junit.Assert.*;
import java.util.Set;
import java.net.URI;
public class UpdatePolicyTest {
 private Set<String> assets(String version){return Set.of("CompChemie-Studio-"+version+"-release.apk","SHA256SUMS.txt","signature.txt");}
 @Test public void versionParsing(){assertEquals(178,UpdatePolicy.code("android-v1.7.8"));assertEquals(200,UpdatePolicy.code("android-v2.0.0"));assertEquals(1099,UpdatePolicy.code("android-v10.9.9"));}
 @Test public void malformedTags(){for(String s:new String[]{null,"","v1.7.8","android-v1.7.8-beta","android-v1.10.0","android-v1.7.8/evil","android-v100.0.0"})assertEquals(-1,UpdatePolicy.code(s));}
 @Test public void newerAccepted(){assertTrue(UpdatePolicy.newer("android-v1.7.9",178,false,false,assets("1.7.9")));assertTrue(UpdatePolicy.newer("android-v2.0.0",178,false,false,assets("2.0.0")));}
 @Test public void sameVersionNotUpdate(){assertFalse(UpdatePolicy.newer("android-v1.7.8",178,false,false,assets("1.7.8")));}
 @Test public void downgradeNotUpdate(){assertFalse(UpdatePolicy.newer("android-v1.7.7",178,false,false,assets("1.7.7")));}
 @Test public void draftRejected(){assertThrows(IllegalArgumentException.class,()->UpdatePolicy.newer("android-v1.7.9",178,true,false,assets("1.7.9")));}
 @Test public void prereleaseRejected(){assertThrows(IllegalArgumentException.class,()->UpdatePolicy.newer("android-v1.7.9",178,false,true,assets("1.7.9")));}
 @Test public void missingChecksumRejected(){assertThrows(IllegalArgumentException.class,()->UpdatePolicy.newer("android-v1.7.9",178,false,false,Set.of("CompChemie-Studio-1.7.9-release.apk","signature.txt")));}
 @Test public void missingSignatureRejected(){assertThrows(IllegalArgumentException.class,()->UpdatePolicy.newer("android-v1.7.9",178,false,false,Set.of("CompChemie-Studio-1.7.9-release.apk","SHA256SUMS.txt")));}
 @Test public void wrongApkRejected(){assertThrows(IllegalArgumentException.class,()->UpdatePolicy.newer("android-v1.7.9",178,false,false,assets("1.7.8")));assertThrows(IllegalArgumentException.class,()->UpdatePolicy.newer("android-v1.7.9",178,false,false,Set.of("CompChemie-Studio-1.7.9-debug.apk","SHA256SUMS.txt","signature.txt")));}
 @Test public void malformedReleaseRejected(){assertThrows(IllegalArgumentException.class,()->UpdatePolicy.newer("invalid",178,false,false,assets("1.7.9")));assertThrows(IllegalArgumentException.class,()->UpdatePolicy.newer("android-v1.7.9",178,false,false,null));}
 @Test public void officialEndpointsFixed(){assertEquals("https://github.com/Subhasischem/CompChemie/releases",UpdatePolicy.RELEASES_URL);assertEquals("https://api.github.com/repos/Subhasischem/CompChemie/releases/latest",UpdatePolicy.API_URL);assertEquals("https",URI.create(UpdatePolicy.RELEASES_URL).getScheme());assertNull(URI.create(UpdatePolicy.RELEASES_URL).getUserInfo());}
}
