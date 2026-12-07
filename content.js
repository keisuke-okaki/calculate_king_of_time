(function () {
    'use strict';

    const WARK_DAY_TYPE = ['平日'];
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

        // 3. 全体の勤務時間と「フレックス勤務」日数の集計
        rows.forEach((row) => {
            const scheduleElem = row.querySelector('td.schedule.specific-timecard_schedule');
            if (!scheduleElem) return;
            const scheduleText = scheduleElem.textContent.trim();

            const workTimeElem = row.querySelector('td.specific-align_right.all_work_time');
            if (!workTimeElem) return;
            const workTimeStr = workTimeElem.textContent.trim();

            const dayTypeElem = row.querySelector('td.work_day_type');
            console.log(dayTypeElem)
            if (!dayTypeElem) return;
            const dayType = dayTypeElem.textContent.trim();
            console.log(dayType)

            const isFlexibleWork = WARK_DAY_TYPE.some(term => dayType.includes(term));
            if (isFlexibleWork) {
                const currentMinutes = convertToMinutes(workTimeStr);
                if (workTimeStr && currentMinutes > 0) {
                    totalMinutes += currentMinutes;
                    passedDays++;
                }
                else if (scheduleText == 'フレックス勤務') {
                    remainingDays++;
                }
                else if (scheduleText.includes('0.5')) {
                    totalMinutes += convertToMinutes('4.00');
                }
                else if (scheduleText.includes('休')) {
                    totalMinutes += convertToMinutes('8.00');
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

        // 全体的にサイズをコンパクトにし、配色を落ち着いたモノトーン・シンプル系に修正
        container.style.cssText = `
            position: fixed; top: 45px; right: 15px; background: rgba(28, 28, 30, 0.96);
            color: #eee; padding: 12px; border-radius: 8px; z-index: 99999; font-size: 12px;
            box-shadow: 0 4px 12px rgba(0,0,0,0.4); font-family: sans-serif; width: 240px; border: 1px solid #3a3a3c;
        `;

        let extraDisplay = '';
        if (data.extraRaw > 0) {
            extraDisplay = `<span style="color: #64b5f6; font-weight: bold;">＋${toReadable(data.extra)}</span>`;
        } else if (data.extraRaw < 0) {
            extraDisplay = `<span style="color: #ff8a80; font-weight: bold;">${toReadable(data.extra)}</span>`;
        } else {
            extraDisplay = `<span style="color: #8e8e93;">±0분</span>`;
        }

        const liveTitle = data.isCalculatedWithEndTime ? "今日の稼働 (打刻確定)" : "現在の今日の稼働 (換算中)";
        const todayLiveDisplay = data.hasStartTime ? toReadable(data.todayLive) : `<span style="color:#ff8a80;">検出不可</span>`;
        const targetDisplay = parseFloat(data.target) > 0 ? toReadable(data.target) : `<span style="color:#ff8a80;">取得失敗</span>`;

        container.innerHTML = `
            <h4 style="margin: 0 0 8px 0; color: #fff; font-size: 13px; border-bottom: 1px solid #3a3a3c; padding-bottom: 6px; display: flex; justify-content: space-between; align-items: center;">
                <span>📊 勤務シミュレーター</span>
                <span style="font-size: 11px; color: #8e8e93; cursor: pointer; padding: 2px 4px;" onclick="this.closest('#kot-calc-result').remove()">✕</span>
            </h4>

            <div id="simulator-body" style="overflow: hidden;">
                <div style="background: rgba(255, 255, 255, 0.04); border: 1px solid #3a3a3c; padding: 8px; border-radius: 4px; text-align: center; margin-bottom: 8px;">
                    <span style="font-size: 10px; color: #aeaeb2; display: block; margin-bottom: 2px;">${liveTitle}</span>
                    <strong style="font-size: 16px; color: #fff;">${todayLiveDisplay}</strong>
                </div>

                <table style="width: 100%; border-collapse: collapse; margin-bottom: 8px; font-size: 12px;">
                    <tr><td style="color:#text-secondary; color: #aeaeb2; padding: 2px 0;">当月所定時間:</td><td style="text-align:right; font-weight:bold; color: #fff;">${targetDisplay}</td></tr>
                    <tr><td style="color:#aeaeb2; padding: 2px 0;">現在の合計勤務:</td><td style="text-align:right; font-weight:bold; color: #fff;">${toReadable(data.total)}</td></tr>
                    <tr style="border-bottom: 1px dashed #3a3a3c;"><td style="color:#aeaeb2; padding: 2px 0;">現在の進捗状況:</td><td style="text-align:right;">${extraDisplay}</td></tr>

                    <tr><td style="color:#ffb74d; padding: 5px 0 2px 0;">残り必要時間:</td><td style="text-align:right; font-weight:bold; color:#ffb74d; padding-top: 5px;">${toReadable(data.remaining)}</td></tr>
                    <tr><td style="color:#aeaeb2; padding: 2px 0;">残りの対象日数:</td><td style="text-align:right; font-weight:bold; color: #fff;">${data.remainingDays} 日 <span style="font-size:10px; color:#8e8e93; font-weight:normal;">(${data.passedDays}日消化)</span></td></tr>
                </table>

                <div style="background: rgba(255, 255, 255, 0.04); padding: 8px; border-radius: 4px; text-align: center; margin-bottom: 6px;">
                    <span style="font-size: 10px; color: #81c784; display: block; font-weight: bold;">1日あたりの目標時間</span>
                    <strong style="font-size: 16px; color: #81c784;">${toReadable(data.dailyRequired)}<span style="font-size: 11px; font-weight: normal;"> /日</span></strong>
                </div>
            </div>

            <div style="border-top: 1px solid #3a3a3c; margin-top: 6px; padding-top: 4px; text-align: center;">
                <span id="simulator-toggle-btn" style="font-size: 10px; color: #8e8e93; cursor: pointer; user-select: none; display: block; width: 100%;" title="開閉">▲ 閉じる</span>
            </div>
        `;

        document.body.appendChild(container);

        // スコープのバグを防ぐため、displayResultsの内部でイベントを設定
        const toggleBtn = container.querySelector('#simulator-toggle-btn');
        const body = container.querySelector('#simulator-body');

        if (toggleBtn && body) {
            toggleBtn.addEventListener('click', () => {
                if (body.style.display === 'none') {
                    body.style.display = 'block';
                    toggleBtn.textContent = '▲ 閉じる';
                } else {
                    body.style.display = 'none';
                    toggleBtn.textContent = '▼ 詳細を開く';
                }
            });
        }
    }
})();
