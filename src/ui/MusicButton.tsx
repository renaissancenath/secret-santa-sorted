import { useEffect, useState } from 'react';
import { isPlaying, onMusicChange, startMusic, stopMusic } from '../audio/music';
import { Music, MusicOff } from './Icons';

export default function MusicButton() {
  const [on, setOn] = useState(isPlaying());
  useEffect(() => {
    const off = onMusicChange(setOn);
    return () => {
      off();
    };
  }, []);
  return (
    <button
      className={`music-btn ${on ? 'on' : ''}`}
      onClick={() => (on ? stopMusic() : startMusic())}
      aria-pressed={on}
      aria-label={on ? 'Turn music off' : 'Play Jingle Bells'}
      title={on ? 'Music on' : 'Music off'}
    >
      {on ? <Music size={20} /> : <MusicOff size={20} />}
      <span className="eq" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
    </button>
  );
}
