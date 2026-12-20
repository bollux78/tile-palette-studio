import org.teavm.jso.JSBody;
import sgdk.xgm2tool.Launcher;
import sgdk.xgm2tool.format.VGM;
import sgdk.xgm2tool.format.XGM;
public class Web {
 @JSBody(script="return self.input.length;") static native int length();
 @JSBody(params={"i"},script="return self.input[i];") static native int read(int i);
 @JSBody(params={"n"},script="self.output=new Uint8Array(n);") static native void init(int n);
 @JSBody(params={"i","v"},script="self.output[i]=v;") static native void put(int i,int v);
 public static void main(String[] args) throws Exception {
  Launcher.silent=true; Launcher.sampleRateFix=false;Launcher.sampleIgnore=false;
  byte[] b=new byte[length()];for(int i=0;i<b.length;i++)b[i]=(byte)read(i);
  b[36]=60;
  byte[] result=new XGM(new VGM(b,true),true).asByteArray();
  init(result.length);for(int i=0;i<result.length;i++)put(i,result[i]);
 }
}
