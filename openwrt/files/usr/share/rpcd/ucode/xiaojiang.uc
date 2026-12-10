import * as fs from 'fs';

return {
	xiaojiang: {
		flow: {
			call: function() {
				let raw;

				try { raw = fs.readfile('/tmp/xj-flow.json'); }
				catch (e) { return { ok: false, error: '尚未采集到数据' }; }

				try {
					let data = json(raw);
					if (type(data) != 'object')
						return { ok: false, error: '缓存数据格式错误' };
					return data;
				}
				catch (e) {
					return { ok: false, error: '缓存数据解析失败' };
				}
			}
		}
	}
};
