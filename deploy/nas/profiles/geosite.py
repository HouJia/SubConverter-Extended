"""读取 GeoSite 的精确域名和域名后缀。"""
import re


def varint(data, offset):
    val = 0
    for shift in range(0, 70, 7):
        b = data[offset]
        offset += 1
        val |= (b & 127) << shift
        if b < 128:
            return (val, offset)
    raise ValueError('varint')

def fields(data):
    i = 0
    while i < len(data):
        (key, i) = varint(data, i)
        if key & 7 == 0:
            (val, i) = varint(data, i)
        elif key & 7 == 2:
            (length, i) = varint(data, i)
            val = data[i:i + length]
            i += length
        else:
            raise ValueError('wire type')
        yield (key >> 3, val)

def read_sites(path, wanted):
    """读取本地 GeoSite 分类，只转换精确域名和后缀。"""
    res = {}
    for (k, blob) in fields(path.read_bytes()):
        if k != 1:
            continue
        f = list(fields(blob))
        key = next((value.decode().upper() for (k, value) in f if k == 1))
        if key not in wanted:
            continue
        res[key] = []
        for (k, b) in f:
            if k != 2:
                continue
            a = dict(fields(b))
            kind = a.get(1, 0)
            domain = a[2].decode()
            if kind in (2, 3) and re.fullmatch('[a-zA-Z0-9_.-]+', domain):
                res[key].append(('DOMAIN-SUFFIX' if kind == 2 else 'DOMAIN', domain))
    if wanted != set(res):
        raise ValueError('缺少 GeoSite 分类')
    return res
