(function () {
    'use strict';

    console.log('%c[KOT Calc] フレックス勤務判定版が起動しました。', 'color: #4fc3f7; font-weight: bold;');

    window.addEventListener('load', () => {
        setTimeout(calculateKOT, 1500);
    });

    function convertToMinutes(timeStr) {
        if (!timeStr || isNaN(parseFloat(timeStr))) return 0;
        const num = parseFloat(timeStr);
        const hours = Math.floor(num);
        const minutes = Math.round((num - hours) * 100);
        return (hours * 60) + minutes;
    }

    function timeStringToMinutes(timeStr) {
        if (!timeStr) return null;
        const match = timeStr.match(/(\d{2}):(\d{2})/);
        if (!match) return null;
        return (parseInt(match[1], 10) * 60) + parseInt(match[2], 10);
    }

    function formatToKOTString(totalMinutes) {
        const absoluteMinutes = Math.abs(totalMinutes);
        const hours = Math.floor(absoluteMinutes / 60);
        const minutes = Math.round(absoluteMinutes % 60);
        const minutesStr = minutes.toString().padStart(2, '0');
        return `${totalMinutes < 0 ? '-' : ''}${hours}.${minutesStr}`;
    }

    function toReadable(str) {
        const isNegative = str.startsWith('-');
        const cleanStr = isNegative ? str.substring(1) : str;
        const parts = cleanStr.split('.');
        if (parts.length < 2) return `${str}h`;
        return `${isNegative ? '- ' : ''}${parts[0]}.${parts[1]}h`;
    }

    function calculateKOT() {
        const now = new Date();
        const todayDay = now.getDate();
        const rows = document.querySelectorAll('tr');

        let targetMinutes = 0;
        let targetHoursStr = "0.00";

        let todayStartTimeMinutes = null;
        let todayEndTimeMinutes = null;

        let totalMinutes = 0;
        let passedDays = 0;
        let remainingDays = 0;

        // 1. 所定時間の取得
        const splitterCands = document.querySelectorAll('td.htBlock-normalTable_splitter');
        for (let i = 0; i < splitterCands.length; i++) {
            const txt = splitterCands[i].textContent.trim();
            const num = parseFloat(txt);
            if (!isNaN(num) && num > 0) {
                targetHoursStr = txt;
                targetMinutes = convertToMinutes(txt);
                break;
            }
        }

        // 2. 今日の行から出勤・退勤時刻を探す
        for (let row of rows) {
            const dateElem = row.querySelector('td[data-ht-identity-cell="specific-sidemenu_date"]');

            if (dateElem) {
                const dateText = dateElem.textContent.trim();
                const numbers = dateText.match(/\d+/g);

                if (numbers) {
                    const rowDay = parseInt(numbers[numbers.length - 1], 10);

                    if (rowDay === todayDay) {
                        const startTd = row.querySelector('td[data-ht-sort-index="START_TIMERECORD"]');
                        if (startTd) {
                            const startMatch = startTd.textContent.trim().match(/(\d{2}:\d{2})/);
                            if (startMatch) todayStartTimeMinutes = timeStringToMinutes(startMatch[1]);
                        }

                        const endTd = row.querySelector('td[data-ht-sort-index="END_TIMERECORD"]');
                        if (endTd) {
                            const endMatch = endTd.textContent.trim().match(/(\d{2}:\d{2})/);
                            if (endMatch) todayEndTimeMinutes = timeStringToMinutes(endMatch[1]);
                        }
                        break;
                    }
                }
            }
        }

        // 3. 【修正】全体の勤務時間と「フレックス勤務」日数の集計
        rows.forEach((row) => {
            // [変更] 平日区分ではなく、スケジュールのセルを取得
            const scheduleElem = row.querySelector('td.schedule.specific-timecard_schedule');
            if (!scheduleElem) return;
            const scheduleText = scheduleElem.textContent.trim();

            const workTimeElem = row.querySelector('td.specific-align_right.all_work_time');
            if (!workTimeElem) return;
            const workTimeStr = workTimeElem.textContent.trim();

            // スケジュール列に「フレックス勤務」という文字列が含まれている日を対象にする
            // ※ もし「フレックス勤務」以外のシフト名も対象にしたい場合は、!scheduleText (空欄じゃない) 等に変更も可能です。
            if (scheduleText.includes('フレックス勤務')) {
                const currentMinutes = convertToMinutes(workTimeStr);
                if (workTimeStr && currentMinutes > 0) {
                    totalMinutes += currentMinutes;
                    passedDays++;
                } else {
                    remainingDays++;
                }
            }
        });

        // 4. 今日の稼働時間の計算
        let todayLiveWorkMinutes = 0;
        let isCalculatedWithEndTime = false;

        if (todayStartTimeMinutes !== null) {
            let endMinutes = 0;

            if (todayEndTimeMinutes !== null) {
                endMinutes = todayEndTimeMinutes;
                isCalculatedWithEndTime = true;
            } else {
                endMinutes = (now.getHours() * 60) + now.getMinutes();
            }

            const elapsed = endMinutes - todayStartTimeMinutes;
            todayLiveWorkMinutes = elapsed >= 60 ? (elapsed - 60) : Math.max(0, elapsed);
        }

        const totalWeekdayCount = passedDays + remainingDays;
        const standardDailyMinutes = totalWeekdayCount > 0 ? (targetMinutes / totalWeekdayCount) : 0;
        const expectedMinutesUpToToday = Math.round(passedDays * standardDailyMinutes);
        const extraMinutes = totalMinutes - expectedMinutesUpToToday;

        const remainingMinutes = Math.max(0, targetMinutes - totalMinutes);
        const dailyRequiredMinutes = remainingDays > 0 ? Math.ceil(remainingMinutes / remainingDays) : 0;

        // 5. 結果表示
        displayResults({
            target: targetHoursStr,
            total: formatToKOTString(totalMinutes),
            remaining: formatToKOTString(remainingMinutes),
            passedDays,
            remainingDays,
            dailyRequired: formatToKOTString(dailyRequiredMinutes),
            extra: formatToKOTString(extraMinutes),
            extraRaw: extraMinutes,
            todayLive: formatToKOTString(todayLiveWorkMinutes),
            hasStartTime: (todayStartTimeMinutes !== null),
            isCalculatedWithEndTime: isCalculatedWithEndTime
        });
    }

    function displayResults(data) {
        const existingContainer = document.getElementById('kot-calc-result');
        if (existingContainer) existingContainer.remove();

        const container = document.createElement('div');
        container.id = 'kot-calc-result';
        container.style.cssText = `
      position: fixed; top: 45px; right: 15px; background: rgba(30, 30, 30, 0.95);
      color: #fff; padding: 18px; border-radius: 10px; z-index: 99999; font-size: 14px;
      box-shadow: 0 4px 15px rgba(0,0,0,0.5); font-family: sans-serif; min-width: 290px; border: 1px solid #444;
    `;

        let extraDisplay = '';
        if (data.extraRaw > 0) {
            extraDisplay = `<span style="color: #4fc3f7; font-weight: bold;">＋${toReadable(data.extra)} (貯金)</span>`;
        } else if (data.extraRaw < 0) {
            extraDisplay = `<span style="color: #ff8a80; font-weight: bold;">${toReadable(data.extra)} (遅れ)</span>`;
        } else {
            extraDisplay = `<span style="color: #aaa;">±0分</span>`;
        }

        const liveTitle = data.isCalculatedWithEndTime ? "⏱ 今日の稼働時間 (退勤打刻より確定)" : "⏱ 現在の今日の稼働時間 (現在時刻で換算中)";
        const todayLiveDisplay = data.hasStartTime ? toReadable(data.todayLive) : `<span style="color:#ff8a80; font-weight:bold;">出勤時間を検出できません</span>`;
        const targetDisplay = parseFloat(data.target) > 0 ? toReadable(data.target) : `<span style="color:#ff6b6b; font-weight:bold;">取得失敗</span>`;

        container.innerHTML = `
        <h4 style="margin: 0 0 12px 0; color: #4fc3f7; font-size: 15px; border-bottom: 1px solid #444; padding-bottom: 6px; display: flex; justify-content: space-between; align-items: center;">
            <span>📊 勤務時間シミュレーター</span>
            <div style="display: flex; gap: 10px; align-items: center;">
            <span id="simulator-toggle-btn" style="font-size: 12px; color: #aaa; cursor: pointer; user-select: none;" title="最小化/展開">─</span>
            <span style="font-size: 11px; color: #aaa; cursor: pointer;" onclick="this.closest('#' + '${container.id}').remove()">✕</span>
            </div>
        </h4>

        <div id="simulator-body" style="transition: max-height 0.2s ease-out; overflow: hidden;">
            <div style="background: rgba(79, 195, 247, 0.1); border: 1px solid rgba(79, 195, 247, 0.3); padding: 10px; border-radius: 6px; text-align: center; margin-bottom: 12px;">
            <span style="font-size: 11px; color: #4fc3f7; display: block; font-weight: bold; margin-bottom: 2px;">${liveTitle}</span>
            <strong style="font-size: 20px; color: #fff;">${todayLiveDisplay}</strong>
            </div>

            <table style="width: 100%; border-collapse: collapse; margin-bottom: 10px; font-size: 13px;">
            <tr><td style="color:#aaa; padding: 3px 0;">当月所定時間:</td><td style="text-align:right; font-weight:bold;">${targetDisplay}</td></tr>
            <tr><td style="color:#aaa; padding: 3px 0;">現在の合計勤務:</td><td style="text-align:right; font-weight:bold;">${toReadable(data.total)}</td></tr>
            <tr style="border-bottom: 1px dashed #555;"><td style="color:#aaa; padding: 3px 0;">現在の進捗状況:</td><td style="text-align:right;">${extraDisplay}</td></tr>

            <tr><td style="color:#ffb74d; padding: 6px 0 3px 0;">残り必要時間:</td><td style="text-align:right; font-weight:bold; color:#ffb74d; padding-top: 6px;">${toReadable(data.remaining)}</td></tr>
            <tr><td style="color:#aaa; padding: 3px 0;">残りの対象日数:</td><td style="text-align:right; font-weight:bold;">${data.remainingDays} 日 <span style="font-size:11px; color:#aaa; font-weight:normal;">(消化:${data.passedDays}日)</span></td></tr>
            </table>

            <div style="background: rgba(255,255,255,0.05); padding: 10px; border-radius: 6px; text-align: center;">
            <span style="font-size: 11px; color: #66bb6a; display: block; font-weight: bold;">1日あたりの目標勤務時間</span>
            <strong style="font-size: 20px; color: #66bb6a;">${toReadable(data.dailyRequired)} <span style="font-size: 13px;">/ 日</span></strong>
            </div>
        </div>
        `;

        document.body.appendChild(container);



    }
    // ▼ 追加: ボタンをクリックしたときの伸縮・文字切り替えイベント
    // ※innerHTMLを代入した直後に実行されるようにしてください
    setTimeout(() => {
        const toggleBtn = container.querySelector('#simulator-toggle-btn');
        const body = container.querySelector('#simulator-body');

        if (toggleBtn && body) {
            toggleBtn.addEventListener('click', () => {
                if (body.style.display === 'none') {
                    body.style.display = 'block';
                    toggleBtn.textContent = '─'; // 開いているときはマイナス
                    container.style.height = 'auto'; // 親要素の高さ調整
                } else {
                    body.style.display = 'none';
                    toggleBtn.textContent = '▢'; // 閉じているときは四角（または ＋ などお好みで）
                }
            });
        }
    }, 0);
})();
