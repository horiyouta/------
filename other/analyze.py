import librosa
import numpy as np
import json

def analyze_water_sound(audio_path, output_json="sound_index.json"):
    print(f"Loading {audio_path}...")
    # 音声をロード（モノラル、サンプリングレート22050Hz）
    y, sr = librosa.load(audio_path, sr=22050, mono=True)
    
    # 0.05秒ごとのフレームサイズ設定
    hop_length = int(sr * 0.025) # 25msステップ
    frame_length = int(sr * 0.05) # 50msウィンドウ
    
    # 音量（RMS：実効値）の計算 = 水をかく強さ
    rms = librosa.feature.rms(y=y, frame_length=frame_length, hop_length=hop_length)[0]
    
    # 0.0 〜 1.0 に正規化
    rms_min, rms_max = np.min(rms), np.max(rms)
    rms_norm = (rms - rms_min) / (rms_max - rms_min + 1e-6)
    
    # 各フレームのタイムスタンプと強度を記録
    frames_data = []
    times = librosa.frames_to_time(np.arange(len(rms)), sr=sr, hop_length=hop_length)
    
    for t, val in zip(times, rms_norm):
        frames_data.append({
            "time": round(float(t), 3),
            "intensity": round(float(val), 3)
        })
        
    output_data = {
        "sampleRate": sr,
        "duration": float(librosa.get_duration(y=y, sr=sr)),
        "frames": frames_data
    }
    
    with open(output_json, "w", encoding="utf-8") as f:
        json.dump(output_data, f, indent=2)
        
    print(f"成功: {output_json} に解析データを保存しました。（全 {len(frames_data)} フレーム）")

if __name__ == "__main__":
    # sound.mp3 を指定して実行
    analyze_water_sound("sound.mp3")