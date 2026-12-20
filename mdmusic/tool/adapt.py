# Replace the Java Sound desktop backend only. Input/output unsigned 8-bit mono.
from pathlib import Path
p=Path('src/main/java/Util.java')
s=p.read_text()
a=s.index('        final AudioFormat audioFormat',s.index('public static byte[] resample('))
b=s.index('        if (align > 1)',a)
s=s[:a]+'''        if(inputRate<=0||outputRate<=0||len<0||offset<0||len>data.length-offset)
            throw new IOException("Invalid PCM range");
        double step=(double)inputRate/outputRate;
        if(len/step>16777216)throw new IOException("Sample too large");
        ByteArrayOutputStream resultOS=new ByteArrayOutputStream();
        for(int i=0;i*step<len;i++){
            double x=i*step;
            int j=(int)x;
            double y=0;
            if(step<=1){
                int first=data[offset+j]&255;
                int second=data[offset+Math.min(len-1,j+1)]&255;
                y=first+(second-first)*(x-j);
            }else{
                double end=Math.min(len,x+step);
                for(;j<end;j++)
                    y+=(data[offset+j]&255)*(Math.min(end,j+1)-Math.max(x,j));
                y/=end-x;
            }
            resultOS.write((int)(y+0.5));
        }

'''+s[b:]
p.write_text(s)
