package dev.yash.portfolio;

import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.security.KeyStore;
import java.nio.charset.StandardCharsets;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;

final class DeviceVault {
 static final String SLOT="linkedAndroid";
 private static final String ALIAS="StudioDeviceV1";
 private static SecretKey key(boolean create)throws Exception{
  KeyStore store=KeyStore.getInstance("AndroidKeyStore");
  store.load(null);
  if(store.containsAlias(ALIAS))return (SecretKey)store.getKey(ALIAS,null);
  if(!create)throw new java.io.IOException("Pair this device again.");
  KeyGenerator generator=KeyGenerator.getInstance("AES","AndroidKeyStore");
  generator.init(new KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
   .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
  return generator.generateKey();
 }
 static void save(SharedPreferences prefs,String credential)throws Exception{
  Cipher c=Cipher.getInstance("AES/GCM/NoPadding");
  c.init(Cipher.ENCRYPT_MODE,key(true));
  String sealed=Base64.encodeToString(c.getIV(),Base64.NO_WRAP)+"."+Base64.encodeToString(c.doFinal(credential.getBytes(StandardCharsets.UTF_8)),Base64.NO_WRAP);
  if(!prefs.edit().putString(SLOT,sealed).remove("key").commit())throw new java.io.IOException("Could not save the pairing.");
 }
 static String read(SharedPreferences prefs)throws Exception{
  String[] packed=prefs.getString(SLOT,"").split("\\.");
  if(packed.length!=2)throw new java.io.IOException("Pair this device again.");
  Cipher c=Cipher.getInstance("AES/GCM/NoPadding");
  c.init(Cipher.DECRYPT_MODE,key(false),new GCMParameterSpec(128,Base64.decode(packed[0],Base64.NO_WRAP)));
  return new String(c.doFinal(Base64.decode(packed[1],Base64.NO_WRAP)),StandardCharsets.UTF_8);
 }
}
