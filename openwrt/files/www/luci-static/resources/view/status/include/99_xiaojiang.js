'use strict';
'require baseclass';
'require rpc';

var callFlow = rpc.declare({ object: 'xiaojiang', method: 'flow' });

function gb(mb) {
	return (mb / 1024).toFixed(2) + ' GB';
}

function bar(percent, warn) {
	var color = warn ? '#f59e0b' : '#3b82f6';

	return E('div', {
		style: 'height:8px;border-radius:999px;background:rgba(127,127,127,.18);overflow:hidden;margin:8px 0'
	}, [
		E('div', {
			style: 'height:100%;width:%s;border-radius:999px;background:%s;transition:width .3s'.format(
				Math.min(100, Math.max(0, percent)).toFixed(1) + '%', color)
		})
	]);
}

function history(days) {
	if (!Array.isArray(days) || days.length == 0)
		return E('em', {}, [ _('暂无每日数据') ]);

	var max = 1;
	for (var i = 0; i < days.length; i++)
		if (days[i].used_mb > max)
			max = days[i].used_mb;

	var row = E('div', {
		style: 'display:flex;align-items:flex-end;gap:6px;height:58px;margin-top:4px'
	});

	var ordered = days.slice().reverse();
	for (var j = 0; j < ordered.length; j++) {
		var item = ordered[j];
		var height = Math.max(2, Math.round(item.used_mb / max * 38));

		row.appendChild(E('div', {
			style: 'flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:3px;min-width:0',
			title: item.date + '  ' + gb(item.used_mb)
		}, [
			E('div', {
				style: 'width:100%;max-width:26px;height:' + height + 'px;background:#3b82f6;border-radius:3px 3px 0 0'
			}),
			E('span', { style: 'font-size:10px;color:#8a8a8a;white-space:nowrap' }, [
				item.date.slice(5)
			])
		]));
	}

	return row;
}

return baseclass.extend({
	title: _('小鲸流量'),

	load: function() {
		return L.resolveDefault(callFlow(), { ok: false, error: _('服务未就绪') });
	},

	render: function(data) {
		data = data || {};

		if (!data.ok) {
			return E('div', {}, [
				E('p', { style: 'color:#d9534f;margin:0 0 6px' }, [
					data.error || _('尚未采集到数据')
				]),
				E('p', { style: 'margin:0' }, [
					E('a', { href: L.url('admin/services/xiaojiang') }, [ _('配置卡号') ])
				])
			]);
		}

		var used = data.used_mb || 0;
		var total = data.total_mb || 0;
		var free = data.free_mb;
		var percent = total > 0 ? used / total * 100 : 0;

		var info = E('table', { 'class': 'table' }, [
			E('tr', { 'class': 'tr' }, [
				E('td', { 'class': 'td left', width: '33%' }, [ _('今日用量') ]),
				E('td', { 'class': 'td left' }, [
					E('strong', { style: 'font-size:1.35em' }, [ gb(data.today_mb || 0) ])
				])
			]),
			E('tr', { 'class': 'tr' }, [
				E('td', { 'class': 'td left' }, [ _('已用 / 总量') ]),
				E('td', { 'class': 'td left' }, [
					'%s / %s'.format(gb(used), total > 0 ? gb(total) : _('未知'))
				])
			]),
			E('tr', { 'class': 'tr' }, [
				E('td', { 'class': 'td left' }, [ _('剩余') ]),
				E('td', { 'class': 'td left' }, [
					free < 0 ? _('不限量') : gb(free),
					total > 0 ? ' （%s%%）'.format((100 - percent).toFixed(1)) : ''
				])
			])
		]);

		var footer = E('div', {
			style: 'display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;font-size:11px;color:#8a8a8a;margin-top:6px'
		}, [
			E('span', {}, [
				data.card ? _('卡号') + ' ' + data.card : '',
				data.updated ? ' · ' + _('更新于') + ' ' + data.updated : ''
			]),
			E('a', { href: L.url('admin/services/xiaojiang') }, [ _('设置') ])
		]);

		return E('div', {}, [
			info,
			bar(percent, percent >= 85),
			E('div', { style: 'font-size:12px;color:#666' }, [ _('最近 %d 天').format((data.days || []).length) ]),
			history(data.days),
			footer
		]);
	}
});
