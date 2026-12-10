'use strict';
'require view';
'require form';
'require uci';
'require rpc';
'require fs';
'require ui';

var callFlow = rpc.declare({ object: 'xiaojiang', method: 'flow' });

function gb(mb) {
	return (mb / 1024).toFixed(2) + ' GB';
}

return view.extend({
	load: function() {
		return Promise.all([
			uci.load('xiaojiang'),
			L.resolveDefault(callFlow(), { ok: false })
		]);
	},

	render: function(res) {
		var status = res[1] || {};
		var box;

		if (status.ok) {
			box = E('div', { 'class': 'cbi-section' }, [
				E('h3', {}, [ _('当前状态') ]),
				E('table', { 'class': 'table' }, [
					E('tr', { 'class': 'tr' }, [
						E('td', { 'class': 'td left', width: '33%' }, [ _('今日用量') ]),
						E('td', { 'class': 'td left' }, [ gb(status.today_mb || 0) ])
					]),
					E('tr', { 'class': 'tr' }, [
						E('td', { 'class': 'td left' }, [ _('已用') ]),
						E('td', { 'class': 'td left' }, [ gb(status.used_mb || 0) ])
					]),
					E('tr', { 'class': 'tr' }, [
						E('td', { 'class': 'td left' }, [ _('总量') ]),
						E('td', { 'class': 'td left' }, [
							status.total_mb > 0 ? gb(status.total_mb) : _('不限量 / 未知')
						])
					]),
					E('tr', { 'class': 'tr' }, [
						E('td', { 'class': 'td left' }, [ _('剩余') ]),
						E('td', { 'class': 'td left' }, [
							status.free_mb < 0 ? _('不限量') : gb(status.free_mb || 0)
						])
					]),
					E('tr', { 'class': 'tr' }, [
						E('td', { 'class': 'td left' }, [ _('数据更新') ]),
						E('td', { 'class': 'td left' }, [ status.updated || _('未知') ])
					]),
					E('tr', { 'class': 'tr' }, [
						E('td', { 'class': 'td left' }, [ _('到期时间') ]),
						E('td', { 'class': 'td left' }, [ status.expiry || _('未知') ])
					])
				])
			]);
		}
		else {
			box = E('div', { 'class': 'cbi-section' }, [
				E('h3', {}, [ _('当前状态') ]),
				E('p', { style: 'color:#d9534f' }, [
					status.error || _('尚未采集到数据，保存配置后等待约 1 分钟')
				])
			]);
		}

		var refreshButton = E('button', {
			'class': 'btn cbi-button cbi-button-action',
			click: ui.createHandlerFn(this, function() {
				return fs.exec('/usr/bin/xj-flow', [ 'refresh' ]).then(L.bind(function() {
					ui.addNotification(null, E('p', {}, [ _('已触发刷新') ]));
					window.setTimeout(function() { location.reload(); }, 1500);
				}, this));
			})
		}, [ _('立即刷新') ]);

		var m = new form.Map('xiaojiang', _('小鲸流量'),
			_('读取流量卡的累计用量和每日用量，并显示在 LuCI 首页。'));

		var s = m.section(form.TypedSection, 'xiaojiang', _('账号'));
		s.anonymous = true;
		s.addremove = false;

		var o = s.option(form.Flag, 'enabled', _('启用'));
		o.default = '1';
		o.rmempty = false;

		o = s.option(form.Value, 'card', _('卡号'));
		o.placeholder = '12345678';
		o.rmempty = false;

		o = s.option(form.Value, 'verify', _('手机号后四位'));
		o.password = true;
		o.placeholder = '0000';
		o.rmempty = false;

		o = s.option(form.Value, 'interval', _('刷新间隔'), _('秒，建议不低于 60'));
		o.datatype = 'range(30,3600)';
		o.default = '60';
		o.rmempty = false;

		o = s.option(form.ListValue, 'range', _('首页默认天数'),
			_('首页卡片右上角仍可在 7 / 15 / 30 天之间切换；接口历史不足时只显示已有天数。'));
		o.value('7', _('近 7 天'));
		o.value('15', _('近 15 天'));
		o.value('30', _('近 30 天'));
		o.default = '7';
		o.rmempty = false;

		return m.render().then(function(formNode) {
			return E('div', {}, [
				box,
				E('div', { style: 'margin:8px 0 16px' }, [ refreshButton ]),
				formNode
			]);
		});
	},

	handleSaveApply: function(ev, mode, evdata) {
		return this.super('handleSaveApply', [ ev, mode, evdata ]).then(function() {
			return fs.exec('/etc/init.d/xiaojiang', [ 'restart' ]);
		}).then(function() {
			ui.addNotification(null, E('p', {}, [ _('配置已保存，采集服务已重启') ]));
		});
	}
});
