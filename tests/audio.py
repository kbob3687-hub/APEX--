"""Render APEX audio offline with Playwright and Chrome. No sound reaches the speakers.
Pass tests/fixtures/v8_iv.js to compare APEX IV's original dry mix.
"""
from audio_source import audio_source
import argparse
import json
from pathlib import Path

from playwright.sync_api import sync_playwright


def motor(path):
    source = audio_source(path)
    return '(() => {\n' + source + '\nreturn MotorAudio;\n})()'


parser = argparse.ArgumentParser()
parser.add_argument('reference', type=Path, nargs='?')
parser.add_argument('--channel', default='chrome', help='Playwright channel, e.g. msedge')
args = parser.parse_args()
current = Path(__file__).resolve().parents[1] / 'src' / 'audio.js'
reference = motor(args.reference) if args.reference else 'null'
script = """async () => {
  const previous = %s, current = %s;
  const rms = data => Math.sqrt(data.reduce((a, x) => a + x * x, 0) / data.length);
  const channels = ['engine', 'tyres', 'fx', 'ambient', 'rain'];
  async function render(Motor, channel, wet=0, tunnel=0.1, volume=1,model=0) {
    const context = new OfflineAudioContext(2, 72000, 48000);
    const audio = new Motor();
    if (channel !== 'all') {
      for (let name of channels) audio.setMix(name, name === channel ? volume : 0);
    }
    // OfflineAudioContext starts suspended. Expose running to the real-time
    // scheduling guard before startRendering() commits the automation timeline.
    Object.defineProperty(context, 'state', { value: 'running' });
    if(model)audio.engine(model);
    audio._init(context);
    const d = { speed: 39, rpm: 5900, gear: 3, shifting: 0, boosting: true,
                slip: .73, hit: .16, scrub: .3 };
    audio.update(1 / 60, d, { throttle: .87, brake: 0 }, tunnel, wet, wet);
    const buffer = await context.startRendering();
    return buffer.getChannelData(0);
  }
  const result = {};
  const dry = await render(current, 'all');
  result.apex5 = rms(dry);
  const v8=await render(current,'engine');
  result.modelRms=[rms(v8)];
  result.deltaV8=[];
  for(const id of [1,2,3]){
    const signal=await render(current,'engine',0,.1,1,id);
    result.modelRms.push(rms(signal));
    result.deltaV8.push(rms(signal.map((x,i)=>x-v8[i])));
  }
  if (previous) {
    const first = await render(previous, 'all');
    result.original = rms(first);
    result.delta = rms(dry.map((x, i) => x - first[i]));
  }
  for (let group of [...channels, 'all', 'mute']) result[group] = rms(await render(current, group, 1));
  result.rainTunnel = rms(await render(current, 'rain', 1, 1));
  result.rainDry = rms(await render(current, 'rain'));
  result.engine50 = rms(await render(current, 'engine', 1, .1, .5));
  return result;
}""" % (reference, motor(current))

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel=args.channel, headless=True)
    result = browser.new_page(offline=True).evaluate(script)
    browser.close()

print(json.dumps(result, indent=2))
assert min(result["deltaV8"])>.001 and min(result["modelRms"])>.001
assert all(result[k] > 0 for k in ('engine', 'fx', 'rain', 'tyres', 'ambient'))
assert result['mute'] == result['rainDry'] == 0
assert result['rain'] > result['rainTunnel'] * 8
assert result['engine'] > result['engine50'] > 0
if args.reference:
    assert result['delta'] < 0.00002

