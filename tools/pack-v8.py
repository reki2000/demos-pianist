from pathlib import Path
import re,json,zipfile,shutil,base64,hashlib,subprocess

root=Path(__file__).resolve().parent.parent
build=root/'build'; build.mkdir(exist_ok=True)
verification=root/'docs/verification'; verification.mkdir(parents=True,exist_ok=True)
manifest=json.loads((root/'data/audio-manifest.json').read_text())

page=(root/'dist/index.html').read_text()
page=page.replace('<link rel="stylesheet" href="style.css">','<style>'+(root/'dist/style.css').read_text()+'</style>')
# The web page loads one instrument at a time (dist/loader.js); offline everything is inlined just before the page controls.
groups=json.loads(subprocess.check_output(['node','-e',"global.window={};require('./dist/loader.js');console.log(JSON.stringify([...new Set(Object.values(window.Loader.GROUPS).flat())]))"],cwd=root,text=True))
page=page.replace('<script src="ui.js"></script>',''.join(f'<script src="{name}"></script>\n' for name in groups)+'<script src="ui.js"></script>')
def inline(match):
 name=match[1]
 before=''
 # The standalone file plays offline: every instrument (the piano included) uses its synthesized
 # voice here; the recordings are fetched from their publishers only by the web build.
 if name=='sample-bank.js': before='<script data-source="sample-bank-offline">window.SAMPLE_BANK_DISABLED=true;</script>'
 if name=='loader.js': before='<script data-source="packed">window.RECITAL_PACKED=true;</script>'
 source=(root/'dist'/name).read_text().replace('</script','<\\/script')
 return before+f'<script data-source="{name}">'+source+'</script>'
script_tags=len(re.findall(r'<script src=',page))
page=re.sub(r'<script src="([\w./-]+\.js)"></script>',inline,page)
assert not re.search(r'<script src=|href="style.css"',page)
assert len(re.findall(r'<script(?:\s+data-source="[^"]+")?>',page))==script_tags+2
html=build/'piano-recital-v8.html'
html.write_text(page)

reports={name:json.loads((verification/file).read_text()) for name,file in [
 ('integration','verification.json'),('pianoHands','piano-hand-verification.json'),('sampleEngine','audio-verification.json'),
 ('violinLeftHand','violin-left-hand-verification.json'),('handMesh','hand-mesh-verification.json'),('handedness','handedness-verification.json'),
 ('guitarFingerClearance','guitar-finger-clearance/clearance.json'),
 ('guitarHands','guitar-hands/verification.json'),('guitarSkin','guitar-hands/skin.json'),('guitarGeometry','guitar-hands/geometry.json'),('guitarContinuity','guitar-hands/continuity.json'),
 ('nativeListeningPreview','audio-render-verification.json')] if (verification/file).is_file()}
reports.update(version=8,recordedInstrument=manifest['name'],recordedVelocityLayers=4,
 audioAssets=0,externalAudioZones=len(manifest['assets']),externalAudioBytes=sum(a['bytes'] for a in manifest['assets'].values()),
 performanceNotesAndFingeringPreservedFromV7=False,sourcePitchesAndFingeringsPreserved=False,pianoSourcePitchesAndFingeringsPreserved=True,
 guitarSourceNotesPreserved=True,guitarFingeringsRegenerated=True,compactHandRolledChords=True,
 motionAndScoreUnchangedFromV7=False,characterMesh='smooth-tailcoat',standaloneHTMLBytes=html.stat().st_size,inlineScripts=script_tags+2,requiresRuntimeNetwork=False,
 browserUIAndAuditoryCheck=False)
selection_report=root/'docs/verification/url-selection/browser.json'
if selection_report.is_file():reports['selectionURL']=json.loads(selection_report.read_text())
standalone_selection=root/'docs/verification/url-selection/standalone.json'
if standalone_selection.is_file():reports['standaloneSelectionURL']=json.loads(standalone_selection.read_text())
camera_report=root/'docs/verification/mobile-camera/gestures.json'
if camera_report.is_file():reports['cameraGestures']=json.loads(camera_report.read_text())
for name,file in [('stringScoreBeams','beams.json'),('guitarChordGrips','grips.json')]:
 report=root/'docs/verification/string-notation-grips'/file
 if report.is_file():reports[name]=json.loads(report.read_text())
expression_report=root/'docs/verification/string-player-proportions/motion.json'
if expression_report.is_file():reports['violinExpression']=json.loads(expression_report.read_text())
proportion_report=root/'docs/verification/string-player-proportions/dimensions.json'
if proportion_report.is_file():reports['stringPlayerProportions']=json.loads(proportion_report.read_text())
reports['standaloneValidation']=json.loads(subprocess.check_output(['node','tests/validate-v8.cjs'],cwd=root,text=True))
repertoire_report=root/'docs/verification/repertoire/music.json'
if repertoire_report.is_file():reports['repertoire']=json.loads(repertoire_report.read_text())
cinematic_report=root/'docs/verification/cinematic/camera.json'
if cinematic_report.is_file():reports['cinematicCamera']=json.loads(cinematic_report.read_text())
(verification/'v8-verification.json').write_text(json.dumps(reports,ensure_ascii=False,indent=2)+'\n')
files=[html,root/'README.md',root/'THIRD-PARTY-NOTICES.md',root/'package.json',root/'package-lock.json',
 *(root/'docs').glob('*.md'),
 verification/'v8-verification.json',verification/'audio-verification.json',verification/'audio-render-verification.json',verification/'verification.json',
 verification/'violin-left-hand-verification.json',verification/'hand-mesh-verification.json',verification/'handedness-verification.json',verification/'piano-hand-verification.json',
 build/'piano-audio-preview-v8.mp3',
 *(root/'data/render-check').glob('hands.json'),*(root/'data/render-check').glob('*-motion.gif'),
 *(root/'dist').rglob('*'),*(root/'audio-licenses').glob('*'),
 *(root/'tools').glob('*.cjs'),*(root/'tools').glob('*.py'),*(root/'tests').glob('*.cjs'),*(root/'tests').glob('*.json'),
 *(root/'data').glob('*.json'),*(root/'data').glob('*.b64'),*(root/'data/mutopia-sources').glob('*.ly'),*(root/'data/repertoire-sources').glob('*'),
 *(root/'data/audio-source').glob('*.json')]
for folder in ['guitar-hands','guitar-finger-clearance','violin-left-hand','violin-left-orientation','violin-skin','bow-skin','hand-joins','piano-hands','mobile-camera','url-selection',
               'string-notation-grips','violin-expression','string-player-proportions','thumb-distal','thumb-web','repertoire','cinematic']:
 files.extend((verification/folder).glob('*'))
archive=build/'piano-recital-v8.zip'
with zipfile.ZipFile(archive,'w',zipfile.ZIP_DEFLATED,compresslevel=6) as z:
 for p in files:
  if p.is_file():z.write(p,p.relative_to(root))
with zipfile.ZipFile(archive) as z:assert z.testzip() is None
shutil.copyfile(html,build/'piano-recital.html')
shutil.copyfile(archive,build/'piano-recital.zip')
print(json.dumps({'htmlBytes':html.stat().st_size,'zipBytes':archive.stat().st_size,
                 'audioAssets':0,'inlineScripts':script_tags+2,'report':'docs/verification/v8-verification.json'}))
