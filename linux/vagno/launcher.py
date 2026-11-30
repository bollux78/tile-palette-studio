"""Linux packaging entry point. Upstream converter source remains unmodified."""
import os
import runpy
import sys
from pathlib import Path
# Explicit imports let PyInstaller discover dependencies of the bundled script.
import numpy
from PIL import Image
from PySide6 import QtCore, QtGui, QtWidgets

SOURCE = Path(getattr(sys, '_MEIPASS', Path(__file__).parent)) / 'conversor_imagens_md.py'


def self_test():
    import tempfile
    import traceback
    output = Path(os.environ.get('SGDK_TEST_OUTPUT', '/tmp/sgdk-appimage-test'))
    output.mkdir(parents=True, exist_ok=True)
    module = runpy.run_path(str(SOURCE), run_name='upstream_converter')
    app = QtWidgets.QApplication.instance() or QtWidgets.QApplication([sys.argv[0]])
    state = {'ok': False}

    def exercise():
        try:
            window = module['principal_janela'].janela
            image = Image.new('RGB', (160, 224), '#4477aa')
            pixels = numpy.asarray(image).copy()
            pixels[:112, :80] = [238, 34, 34]
            image = Image.fromarray(pixels)
            source = output / 'input.png'
            image.save(source)
            window.entrada = str(source)
            window.saida = str(output / 'converted')
            Path(window.saida).mkdir(exist_ok=True)
            assert window.pre_visualizar(), 'GUI preview failed'
            assert window.ultimo is not None
            window.adicionar_prioridade((238, 34, 34))
            assert (238, 36, 36) in window.prioridade or len(window.prioridade) == 1
            destination, result = module['converter_arquivo'](str(source), window.saida, window.opcoes(), True)
            with Image.open(destination) as converted:
                assert converted.mode == 'P', converted.mode
                assert converted.size == (160, 224), converted.size
                indices = numpy.asarray(converted)
                for y in range(0, 224, 8):
                    for x in range(0, 160, 8):
                        assert len(numpy.unique(indices[y:y+8, x:x+8] >> 4)) == 1
            app.processEvents()
            assert window.grab().save(str(output / 'linux-interface.png'))
            state['ok'] = True
            print('PASS: Linux GUI, preview, priority color, indexed PNG, one palette per tile', flush=True)
        except BaseException:
            traceback.print_exc()
        finally:
            QtCore.QTimer.singleShot(50, app.quit)

    QtCore.QTimer.singleShot(800, exercise)
    module['principal_janela']()
    return 0 if state['ok'] else 1


if __name__ == '__main__':
    if sys.argv[1:] == ['--linux-self-test']:
        raise SystemExit(self_test())
    runpy.run_path(str(SOURCE), run_name='__main__')
