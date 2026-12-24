"""Build an isolated native-core preview. Never publish this preview."""
import argparse
import importlib.machinery
import json
import pathlib
import shutil
import subprocess
import sys
import tempfile

MODULES = ('kernel', 'advanced', 'workspace_features')

def run(*args, cwd):
    subprocess.run([sys.executable, *args], cwd=cwd, check=True)

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', required=True, type=pathlib.Path)
    parser.add_argument('--output', required=True, type=pathlib.Path)
    args = parser.parse_args()
    src, out = args.source.resolve(), args.output.resolve()
    if out.exists() or src == out or src in out.parents:
        raise SystemExit('Output must be a new directory outside the source tree.')
    manifest = json.loads((src/'package.json').read_text(encoding='utf-8-sig'))
    if (manifest['name'], manifest['publisher'], manifest['version']) != ('pydata-studio','sarah-salary','1.0.5'):
        raise SystemExit('Expected PyData Studio 1.0.5 source.')
    import Cython
    print('Cython:', Cython.__version__, flush=True)
    with tempfile.TemporaryDirectory(prefix='pds-native-') as tmp:
        work = pathlib.Path(tmp)
        for name in MODULES:
            shutil.copy2(src/(name+'.py'), work/(name+'.py'))
        p = work/'kernel.py'
        text = p.read_text(encoding='utf-8')
        marker = "if __name__ == '__main__':\n"
        if text.count(marker) != 1:
            raise SystemExit('Unexpected kernel entry point.')
        p.write_text(text.replace(marker,'def main():\n',1), encoding='utf-8')
        (work/'setup.py').write_text("from setuptools import setup\nfrom Cython.Build import cythonize\nsetup(ext_modules=cythonize(['kernel.py','advanced.py','workspace_features.py'],compiler_directives={'language_level':3,'binding':True,'annotation_typing':False,'infer_types':False,'embedsignature':False},build_dir='generated'))\n", encoding='utf-8')
        run('setup.py','build_ext','--inplace',cwd=work)
        shutil.copytree(src,out,ignore=shutil.ignore_patterns('.git','node_modules','__pycache__','.venv','*.vsix','*.pyc','*.so','*.pyd','.env','release-output'))
        for name in MODULES:
            candidates = [work/(name+s) for s in importlib.machinery.EXTENSION_SUFFIXES if (work/(name+s)).is_file()]
            if len(candidates)!=1:
                raise RuntimeError(f'Expected exactly one native module: {name}')
            shutil.copy2(candidates[0],out/candidates[0].name)
            (out/(name+'.py')).unlink()
        (out/'kernel.py').write_text('import importlib.machinery\nimport pathlib\nimport sys\nif __name__ == "__main__":\n    root = pathlib.Path(__file__).resolve().parent\n    if not any((root / ("kernel" + s)).is_file() for s in importlib.machinery.EXTENSION_SUFFIXES):\n        sys.exit("PyData Studio native preview requires the matching CPython ABI and platform.")\n    from kernel import main\n    main()\n',encoding='utf-8')
    run('-c','import kernel, advanced, workspace_features; from importlib.machinery import ExtensionFileLoader; assert all(isinstance(m.__loader__, ExtensionFileLoader) for m in (kernel,advanced,workspace_features)); print("Native modules verified")',cwd=out)
    run('self_test.py','--report','native-validation.json',cwd=out)
    for test in ('kernel_test','features_test','advanced_test','interrupt_test','hardening_test'):
        run('tests/'+test+'.py',cwd=out)
    print('Native preview passed. NOT a publishable VSIX.',flush=True)

if __name__ == '__main__':
    main()
