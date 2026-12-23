const {cells}=require('../cells');const assert=require('assert');
let c=cells('x=1\n# %% first\ny=2\n# %% second\nz=3');assert.deepStrictEqual(c.map(x=>x.code),['x=1','y=2','z=3']);assert.equal(c[2].start,4);
c=cells('s="""hello\n# %% fake\n"""\n# %% real\nx=1');assert.equal(c.length,2);assert.equal(c[1].code,'x=1');
c=cells('# %%\r\nx=1\r\n# %%\r\nx=2');assert.equal(c.length,2);assert.equal(c[1].code,'x=2');console.log('Cell parser passed');
