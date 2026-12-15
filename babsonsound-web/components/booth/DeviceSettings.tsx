'use client'

import { useEffect, useState } from 'react'
import { Key, Pop, T } from './es2/Stage'

// Which sound devices the studio page uses. Saved on this PC.
//  - input: the mixer feed (the same one that goes on air), for the level meter
//  - music: where background music and the jingle buttons play (a mixer channel or virtual cable that goes on air)

export interface Devices { input: string; music: string }

export default function DeviceSettings({ value, onChange, refresh, onClose }: {
  value: Devices; onChange: (d: Devices) => void; refresh: number; onClose: () => void
}) {
  const [list, setList] = useState<MediaDeviceInfo[]>([])
  useEffect(() => {
    const load = () => navigator.mediaDevices?.enumerateDevices().then(setList).catch(() => setList([]))
    load()
    navigator.mediaDevices?.addEventListener('devicechange', load)
    return () => navigator.mediaDevices?.removeEventListener('devicechange', load)
  }, [refresh])

  const ins = list.filter(d => d.kind === 'audioinput'), outs = list.filter(d => d.kind === 'audiooutput')
  // Each choice is a list on an LCD; the picked one is lit.
  const pick = (label: string, help: string, key: keyof Devices, opts: MediaDeviceInfo[]) => {
    const rows = [{ id: '', name: 'System default' }, ...opts.filter(d => d.deviceId && d.deviceId !== 'default').map(d => ({ id: d.deviceId, name: d.label || 'Unnamed device' }))]
    return (
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
        <T b>{label}</T>
        <T s>{help}</T>
        <div className="lcdc text lw" role="listbox" aria-label={label} style={{ height: 236, padding: 3 }}>
          {rows.map(r => (
            <button key={r.id || 'default'} type="button" role="option" aria-selected={value[key] === r.id} className={`trow row ${value[key] === r.id ? 'sel' : ''}`}
                    onClick={() => onChange({ ...value, [key]: r.id })}>
              <span className="px n">{r.name}</span>
            </button>
          ))}
        </div>
      </div>
    )
  }
  return (
    <Pop id="pop-audio" title="Audio setup" onClose={onClose} lg>
      <T>Which sound devices this computer uses. Set once; it’s remembered.</T>
      <div className="row" style={{ alignItems: 'stretch', gap: 16 }}>
        {pick('Mixer input', 'What goes on air. The level meter listens to it.', 'input', ins)}
        {pick('Music output', 'Where tracks and sound pads play. It has to feed into the mixer.', 'music', outs)}
      </div>
      <div className="keys"><Key size="green-150x28" onClick={onClose}>Done</Key></div>
    </Pop>
  )
}
