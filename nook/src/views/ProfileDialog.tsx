import { useEffect, useRef, useState } from 'react';
import type { Profile } from '../lib/match';

export function ProfileDialog({ initial, onSave, onClose }: { initial: Profile; onSave: (p: Profile) => void; onClose: () => void }) {
  const [p, setP] = useState(initial);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  return (
    <dialog ref={ref} className="dialog" onClose={onClose} aria-labelledby="profile-title">
      <form
        method="dialog"
        onSubmit={(e) => {
          e.preventDefault();
          onSave(p);
          onClose();
        }}
      >
        <h2 id="profile-title">Which spaces can you use?</h2>
        <p className="muted small">Nook hides spaces you can’t get into. This stays on your device.</p>
        <fieldset>
          <legend>I’m a…</legend>
          <label className="radio">
            <input type="radio" name="who" checked={p.who === 'ug'} onChange={() => setP({ ...p, who: 'ug' })} />
            Undergraduate (or visiting student)
          </label>
          <label className="radio">
            <input type="radio" name="who" checked={p.who === 'pg'} onChange={() => setP({ ...p, who: 'pg' })} />
            Postgraduate
          </label>
        </fieldset>
        <label className="radio check">
          <input type="checkbox" checked={p.ds} onChange={(e) => setP({ ...p, ds: e.target.checked })} />
          I’m registered with the Disability Service (shows ATIC spaces)
        </label>
        <div className="dialog-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn primary">
            Save
          </button>
        </div>
      </form>
    </dialog>
  );
}
