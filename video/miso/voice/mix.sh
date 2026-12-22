#!/bin/bash
# usage: mix.sh voice pitch tempo  -> out/voice/sample-<voice>.m4a. Raises pitch and formants together, trims silence, joins lines.
v=$1; p=$2; t=$3; d=out/voice; : > $d/$v.txt
for i in 0 1 2 3 4 5 6 7; do
  ffmpeg -v error -y -i $d/$v-$i.wav -af "silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,asetrate=24000*$p,aresample=48000,atempo=$(node -p "$t/$p"),apad=pad_dur=0.22" $d/$v-$i-cute.wav
  echo "file '$v-$i-cute.wav'" >> $d/$v.txt
done
ffmpeg -v error -y -f concat -i $d/$v.txt -af "highpass=f=140,equalizer=f=3200:t=q:w=1:g=2,deesser=i=0.3,aecho=0.9:0.5:38|61:0.10|0.06,loudnorm=I=-16:TP=-1.5" -ar 48000 -c:a aac -b:a 128k $d/sample-$v.m4a
echo "$v $(ffprobe -v error -show_entries format=duration -of csv=p=0 $d/sample-$v.m4a)"
