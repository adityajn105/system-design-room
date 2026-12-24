"""Transcribe local browser recordings. No network calls or saved recordings."""
import sys, os, io, json, struct
os.environ.update(HF_HUB_OFFLINE="1",TOKENIZERS_PARALLELISM="false")
from faster_whisper import WhisperModel
m = WhisperModel(os.getenv('DESIGN_WHISPER_MODEL','base.en'),device='cpu',compute_type='int8',local_files_only=True,cpu_threads=4)

def recognize(audio,live=False):
    segments,_=m.transcribe(audio,language="en",beam_size=1 if live else 3,
        vad_filter=True,condition_on_previous_text=False,
        vad_parameters={"min_silence_duration_ms":350,"speech_pad_ms":170} if live else None)
    return ' '.join(s.text.strip() for s in segments).strip()

if '--check' in sys.argv:
    print('ready')
elif '--stream' in sys.argv:
    import numpy as np
    while True:
        header=sys.stdin.buffer.read(4)
        if len(header)!=4: break
        n,=struct.unpack('<I',header)
        data=sys.stdin.buffer.read(n)
        if len(data)!=n: break
        try:
            samples=np.frombuffer(data,dtype='<i2').astype(np.float32)/32768
            print(json.dumps({'text':recognize(samples,True)}),flush=True)
        except Exception:
            print('{"error":"Transcription failed"}',flush=True)
else:
    print(recognize(io.BytesIO(sys.stdin.buffer.read())))
