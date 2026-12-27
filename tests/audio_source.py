"""Inline the small ESM dependency for scripted Web Audio checks without a server."""
def audio_source(path):
    src=path.read_text(encoding='utf-8').replace('export class MotorAudio','class MotorAudio')
    line="import { cars } from './cars.js'"
    if line in src:
        profiles=path.with_name('cars.js').read_text(encoding='utf-8').replace('export const ','const ')
        src=src.replace(line,profiles)
    other="import { streetsound } from './soundscape.js'"
    if other in src:
        scene=path.with_name('soundscape.js').read_text(encoding='utf-8').replace('export function ','function ')
        src=src.replace(other,scene)
    return src
