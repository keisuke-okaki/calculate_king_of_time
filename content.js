(function () {
    'use strict';

    console.log('%c[KOT Calc] 進捗・貯金時間計算版が起動しました。', 'color: #4fc3f7; font-weight: bold;');

    window.addEventListener('load', () => {
        setTimeout(calculateKOT, 1500);
    });

    // 「9.05」等の表記を「分」に変換
    function convertToMinutes(timeStr) {
        if (!timeStr || isNaN(parseFloat(timeStr))) return 0;
        const num = parseFloat(timeStr);
        const hours = Math.floor(num);
        const minutes = Math.round((num - hours) * 100);
        return (hours * 60) + minutes;
    }

    // 「分」を「9.05」表記の文字列に戻す
    function formatToKOTString(totalMinutes) {
        const absoluteMinutes = Math.abs(totalMinutes);
        const hours = Math.floor(absoluteMinutes / 60);
        const minutes = Math.round(absoluteMinutes % 60);
        const minutesStr = minutes.toString().padStart(2, '0');
        return `${totalMinutes < 0 ? '-' : ''}${hours}.${minutesStr}`;
    }

    // 表示用に「9.05」を「9時間05分」にする
    function toReadable(str) {
        const isNegative = str.startsWith('-');
        const cleanStr = isNegative ? str.substring(1) : str;
        const parts = cleanStr.split('.');
        if (parts.length < 2) return `${str}時間`;
        return `${isNegative ? 'マイナス ' : ''}${parts[0]}時間${parts[1]}分`;
    }

    function calculateKOT() {
        console.log('%c[KOT Calc] 集計および進捗計算を開始 ----------------', 'color: #66bb6a; font-weight: bold;');

        let targetMinutes = 0;
        let targetHoursStr = "0.00";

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

        // 2. 各日程の行から集計
        const rows = document.querySelectorAll('tr');
        let totalMinutes = 0;     // これまでの合計勤務（分）
        let passedDays = 0;       // 消化済みの平日日数
        let remainingDays = 0;    // 残りの平日日数

        rows.forEach((row) => {
            const dayTypeElem = row.querySelector('td.work_day_type');
            if (!dayTypeElem) return;
            const dayType = dayTypeElem.textContent.trim();

            const workTimeElem = row.querySelector('td.specific-align_right.all_work_time');
            if (!workTimeElem) return;
            const workTimeStr = workTimeElem.textContent.trim();

            if (dayType.includes('平日')) {
                const currentMinutes = convertToMinutes(workTimeStr);
                if (workTimeStr && currentMinutes > 0) {
                    totalMinutes += currentMinutes;
                    passedDays++; // 勤務実績がある平日
                } else {
                    remainingDays++; // 勤務実績が空の平日
                }
            }
        });

        const totalWeekdayCount = passedDays + remainingDays;

        // 3. 各種計算
        const standardDailyMinutes = totalWeekdayCount > 0 ? (targetMinutes / totalWeekdayCount) : 0;
        const expectedMinutesUpToToday = Math.round(passedDays * standardDailyMinutes);
        const extraMinutes = totalMinutes - expectedMinutesUpToToday;

        const remainingMinutes = Math.max(0, targetMinutes - totalMinutes);
        const dailyRequiredMinutes = remainingDays > 0 ? Math.ceil(remainingMinutes / remainingDays) : 0;

        // 4. 結果表示
        displayResults({
            target: targetHoursStr,
            total: formatToKOTString(totalMinutes),
            remaining: formatToKOTString(remainingMinutes),
            passedDays,
            remainingDays,
            dailyRequired: formatToKOTString(dailyRequiredMinutes),
            extra: formatToKOTString(extraMinutes),
            extraRaw: extraMinutes
        });
    }

    function displayResults(data) {
        const existingContainer = document.getElementById('kot-calc-result');
        if (existingContainer) existingContainer.remove();

        const container = document.createElement('div');
        container.id = 'kot-calc-result';

        // 【修正箇所】top を 15px から 45px に変更し、上部に3倍のマージンを持たせました
        container.style.cssText = `
      position: fixed; 
      top: 45px; 
      right: 15px; 
      background: rgba(30, 30, 30, 0.95);
      color: #fff; 
      padding: 18px; 
      border-radius: 10px; 
      z-index: 99999; 
      font-size: 14px;
      box-shadow: 0 4px 15px rgba(0,0,0,0.5); 
      font-family: sans-serif; 
      min-width: 280px; 
      border: 1px solid #444;
    `;

        let extraDisplay = '';
        if (data.extraRaw > 0) {
            extraDisplay = `<span style="color: #4fc3f7; font-weight: bold;">＋${toReadable(data.extra)} (貯金)</span>`;
        } else if (data.extraRaw < 0) {
            extraDisplay = `<span style="color: #ff8a80; font-weight: bold;">${toReadable(data.extra)} (遅れ)</span>`;
        } else {
            extraDisplay = `<span style="color: #aaa;">±0分 (オンペース)</span>`;
        }

        const targetDisplay = parseFloat(data.target) > 0 ? toReadable(data.target) : `<span style="color:#ff6b6b; font-weight:bold;">取得失敗</span>`;

        container.innerHTML = `
      <h4 style="margin: 0 0 12px 0; color: #4fc3f7; font-size: 15px; border-bottom: 1px solid #444; padding-bottom: 6px; display: flex; justify-content: space-between;">
        <span>📊 勤務時間シミュレーター</span>
        <span style="font-size: 11px; color: #aaa; cursor: pointer;" onclick="this.parentElement.remove()">✕</span>
      </h4>
      <table style="width: 100%; border-collapse: collapse; margin-bottom: 10px; font-size: 13px;">
        <tr><td style="color:#aaa; padding: 3px 0;">当月所定時間:</td><td style="text-align:right; font-weight:bold;">${targetDisplay}</td></tr>
        <tr><td style="color:#aaa; padding: 3px 0;">現在の合計勤務:</td><td style="text-align:right; font-weight:bold;">${toReadable(data.total)}</td></tr>
        <tr style="border-bottom: 1px dashed #555;"><td style="color:#aaa; padding: 3px 0;">現在の進捗状況:</td><td style="text-align:right;">${extraDisplay}</td></tr>
        
        <tr><td style="color:#ffb74d; padding: 6px 0 3px 0;">残り必要時間:</td><td style="text-align:right; font-weight:bold; color:#ffb74d; padding-top: 6px;">${toReadable(data.remaining)}</td></tr>
        <tr><td style="color:#aaa; padding: 3px 0;">残りの平日日数:</td><td style="text-align:right; font-weight:bold;">${data.remainingDays} 日 <span style="font-size:11px; color:#aaa; font-weight:normal;">(消化:${data.passedDays}日)</span></td></tr>
      </table>
      <div style="background: rgba(255,255,255,0.05); padding: 10px; border-radius: 6px; text-align: center; margin-top: 5px;">
        <span style="font-size: 11px; color: #66bb6a; display: block; font-weight: bold;">1日あたりの目標勤務時間</span>
        <strong style="font-size: 20px; color: #66bb6a;">${toReadable(data.dailyRequired)} <span style="font-size: 13px;">/ 日</span></strong>
      </div>
    `;
        document.body.appendChild(container);
    }
})();
