/* eslint-disable */
import React from "react";

/**
 * Short Rail ISO – page 2 (format F/CR-BSP-7.5-16-01):
 *  - USFD on-line report (short rails): NDT station SR of the shift
 *  - Flash butt welded rail joints: long rail stationary welding (RSM) and URM
 * Weld counts are shown in Round I; Round II stays blank (rounds are not captured).
 */
const v = (x) => (x === null || x === undefined ? "" : x);

const SignBlock = ({ name }) => (
	<div className="flex justify-end mt-4 mb-6 text-sm">
		<div>
			हस्ताक्षर/Signature: ..............................................<br /><br />
			नाम/Name: {name || ".............................................."}
		</div>
	</div>
);

const DateShiftRow = ({ dateShift, sectionLength, span = 2 }) => (
	<tr>
		<td className="cell-style" colSpan={2}>दिनांक और पारी/DATE &amp; SHIFT : {dateShift}</td>
		<td className="cell-style" colSpan={span}>रेल सेक्शन एवं लम्बाई / Rail Section &amp; Length : {v(sectionLength)}</td>
	</tr>
);

const WeldTable = ({ title, hinTitle, dateShift, j }) => {
	const row = (label, letter, value) => (
		<tr>
			<td className="cell-style w-8">{letter}</td>
			<td className="cell-style">{label}</td>
			<td className="cell-style text-center">{v(value)}</td>
			<td className="cell-style"></td>
		</tr>
	);
	return (
		<>
			<table className="iso-table w-full mt-6">
				<tbody>
					<tr>
						<td className="cell-style" colSpan={4}>
							{hinTitle}<br />{title}
						</td>
					</tr>
					<DateShiftRow dateShift={dateShift} sectionLength={j?.railSectionLength} />
					<tr>
						<td className="cell-style" colSpan={2}>आयामी जाँच / Dimensional Check</td>
						<td className="cell-style text-center">Round - I</td>
						<td className="cell-style text-center">Round - II</td>
					</tr>
					<tr><td className="cell-style" colSpan={4}>जोड़ों की संख्या / No. of JOINTS</td></tr>
					{row("Offered", "a)", j?.dimOffered)}
					{row("Accepted", "b)", j?.dimAccepted)}
					{row("Refinish/Rectification", "c)", j?.dimRefinish)}
					{row("Rejected", "d)", j?.dimRejected)}
					<tr><td className="cell-style" colSpan={4}>अल्ट्रासोनिक परीक्षण / ULTRASONIC Testing</td></tr>
					<tr><td className="cell-style" colSpan={4}>जोड़ों की संख्या / No. of JOINTS</td></tr>
					{row("Offered", "a)", j?.utOffered)}
					{row("Accepted", "b)", j?.utAccepted)}
					{row("Rejected", "c)", j?.utRejected)}
				</tbody>
			</table>
			<SignBlock name={j?.ieName} />
		</>
	);
};

const SriPageTwo = ({ data }) => {
	const dateShift = data?.date ? `${data.date} - ${v(data.shift)}` : "";
	const u = data?.usfdOnline;
	const usfdRow = (letter, label, value) => (
		<tr>
			<td className="cell-style w-8">{letter}</td>
			<td className="cell-style">{label}</td>
			<td className="cell-style text-center" colSpan={2}>{v(value)}</td>
		</tr>
	);

	return (
		<div className="text-sm">
			{data?.manufacturer && <div className="mb-2">Manufacturer: <strong>{data.manufacturer}</strong></div>}

			<table className="iso-table w-full">
				<tbody>
					<tr>
						<td className="cell-style" colSpan={4}>
							यूएसएफडी ऑनलाइन रिपोर्ट (लघु रेल)/ USFD ON-LINE REPORT (Short Rails)
						</td>
					</tr>
					<DateShiftRow dateShift={dateShift} sectionLength={u?.railSectionLength} />
					<tr><td className="cell-style" colSpan={4}>रेलों की संख्या / No. of RAILS</td></tr>
					{usfdRow("a)", "Through On line Machine", u?.throughMachine)}
					{usfdRow("b)", "Suspected", u?.suspected)}
					{usfdRow("c)", "Recycled", u?.recycled)}
					{usfdRow("d)", "Declared Rejected", u?.declaredRejected)}
				</tbody>
			</table>
			<SignBlock name={u?.ieName} />

			<WeldTable
				hinTitle="फ्लैश बट वेल्डेड रेल जोड़ों की रिपोर्ट (लंबी रेल - स्टेशनरी वेल्डिंग)"
				title="FLASH BUTT WELDED RAIL JOINTS REPORT (Long Rail – Stationary Welding)"
				dateShift={dateShift}
				j={data?.weldRsm}
			/>
			<WeldTable
				hinTitle="फ्लैश बट वेल्डेड रेल ज्वाइंट रिपोर्ट (लंबी रेल - स्टेशनरी वेल्डिंग) - यूआरएम"
				title="FLASH BUTT WELDED RAIL JOINTS REPORT (Long Rail – Stationary Welding) - URM"
				dateShift={dateShift}
				j={data?.weldUrm}
			/>
		</div>
	);
};

export default SriPageTwo;
