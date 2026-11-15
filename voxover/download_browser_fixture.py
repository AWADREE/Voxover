"""Isolated download-plumbing fixture: real UI/storage, synthetic inference only.
Run with the app's Python environment; never use the live app's port or folders.
"""
import argparse
from dataclasses import asdict, replace
import hashlib
from pathlib import Path
import shutil
import tempfile
import uuid
import app
from test_fixture import TEST_VOICE

parser = argparse.ArgumentParser()
parser.add_argument('--port', type=int, default=8027)
parser.add_argument('--output-root', default=str(Path(tempfile.gettempdir())/'voxover-download-qa'))
args = parser.parse_args()
root = Path(args.output_root).resolve()
root.mkdir(parents=True, exist_ok=True)
app.OUTPUTS = root
app.VOICES = root/'voices'
item = app.read_voice(TEST_VOICE)
shutil.copyfile(TEST_VOICE, root/'qa-reference.pt')
app.sf.write(root/'qa-reference.wav', app.np.zeros(24000), 24000)

class Encoder:
    def create_voice_clone_prompt(self, ref_audio, ref_text, x_vector_only_mode):
        return [replace(item, ref_text=ref_text)]

app.load_model = lambda *a, **kw: Encoder()
app.release_model = lambda: None

def synthesize(text):
    path = root/f'qa-{uuid.uuid4().hex}.wav'
    app.sf.write(path, app.np.zeros(24000), 24000)
    app.authorize_generated_file(path)
    return str(path), str(path), 'Synthetic fixture ready; no inference.'

def clone(audio, transcript, include_transcript, text, *args, **kwargs):
    wav, download, status = synthesize(text)
    state = {'audio':wav, 'sha256':hashlib.sha256(Path(wav).read_bytes()).hexdigest(),
             'source':'clone_reference', 'transcript':transcript, 'prompt':asdict(item),
             'identity_only':not include_transcript}
    return wav, download, status, state, transcript, False

app.generate_design = lambda text, *a, **kw: synthesize(text)
app.generate = lambda voice, text, *a, **kw: synthesize(text)
app.clone_audition = clone
app.build_ui().queue().launch(server_name='127.0.0.1', server_port=args.port,
    share=False, inbrowser=False, show_error=True, css=app.ui_asset_text('theme.css'),
    allowed_paths=[str(app.ROOT/'assets')])
