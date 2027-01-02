"""Halves the size of the people model by storing its weights as 16-bit numbers. Optional; points move by about a quarter pixel.
Usage: pip install onnx, then python3 tools/shrink.py in.onnx out.onnx"""
import sys
import numpy as np
import onnx
from onnx import TensorProto as T, helper, numpy_helper

model = onnx.load(sys.argv[1])
g, casts = model.graph, []
for t in list(g.initializer):
    if t.data_type == T.FLOAT and np.prod(t.dims) > 512:
        g.initializer.remove(t)
        g.initializer.append(numpy_helper.from_array(numpy_helper.to_array(t).astype(np.float16), t.name + '_h'))
        casts.append(helper.make_node('Cast', [t.name + '_h'], [t.name], to=T.FLOAT))
for i, node in enumerate(casts):
    g.node.insert(i, node)
onnx.checker.check_model(model)
onnx.save(model, sys.argv[2])
