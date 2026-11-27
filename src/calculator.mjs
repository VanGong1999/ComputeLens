const parse=v=>v===null||v===undefined||String(v).trim()===''?null:Number(v);
const round=v=>Math.round((v+Number.EPSILON)*100)/100;
export function calculateRental(input){
 const errors=[],n={};
 const rules={rate:[0,Infinity],cards:[1,100000,true],minCards:[1,100000,true],days:[1,3650,true],hoursPerDay:[0,24],quantumMinutes:[1/60,1440],storageGB:[0,Infinity],storageRate:[0,Infinity],storageDays:[0,3650],storageFreeGB:[0,Infinity],egressGB:[0,Infinity],egressRate:[0,Infinity],extraHourly:[0,Infinity],fixedCost:[0,Infinity],discountPercent:[0,100],promoCredit:[0,Infinity],taxPercent:[0,100]};
 const labels={rate:'GPU单价',cards:'GPU数量',minCards:'整机起租卡数',days:'使用天数',hoursPerDay:'每天开机小时',quantumMinutes:'计费粒度',storageGB:'存储容量',storageRate:'存储单价',storageDays:'存储保留天数',storageFreeGB:'免费存储额度',egressGB:'出网流量',egressRate:'流量单价',extraHourly:'每小时附加费用',fixedCost:'一次性费用',discountPercent:'额外GPU折扣',promoCredit:'优惠券抵扣',taxPercent:'税费率'};
 for(const [key,[min,max,integer]] of Object.entries(rules)){const value=parse(input[key]);if(value===null||!Number.isFinite(value)||value<min||value>max||(integer&&!Number.isInteger(value)))errors.push(`${labels[key]}需为${integer?'整数':''}${min}—${max===Infinity?'有效上限':max}之间的数值`);else n[key]=value;}
 if(!['hourly','monthly'].includes(input.mode))errors.push('选择按时或包月计费');
 if(!['month','hour'].includes(input.storageUnit))errors.push('选择存储计费单位');
 const budget=parse(input.budget);if(budget!==null&&(!Number.isFinite(budget)||budget<0))errors.push('预算需为非负金额，或留空');
 if(!errors.length&&n.cards%n.minCards!==0)errors.push(`此报价要求 ${n.minCards} 卡整机起租，请填写其整数倍`);
 if(errors.length)return {errors};
 const hours=n.days*n.hoursPerDay;
 const billedHours=n.days*Math.ceil(Math.max(0,n.hoursPerDay*60/n.quantumMinutes-1e-10))*n.quantumMinutes/60;
 const months=Math.ceil(n.days/30);
 const undiscounted=n.rate*n.cards*(input.mode==='hourly'?billedHours:months);
 const compute=undiscounted*(1-n.discountPercent/100);
 const billableStorage=Math.max(0,n.storageGB-n.storageFreeGB);
 const storage=billableStorage*n.storageRate*(input.storageUnit==='hour'?n.storageDays*24:n.storageDays/30);
 const egress=n.egressGB*n.egressRate,additional=n.extraHourly*billedHours,fixed=n.fixedCost;
 const subtotal=Math.max(0,compute+storage+egress+additional+fixed-n.promoCredit),tax=subtotal*n.taxPercent/100,total=subtotal+tax;
 if(![hours,billedHours,undiscounted,subtotal,total].every(v=>Number.isFinite(v)&&v<=Number.MAX_SAFE_INTEGER/100))return {errors:['金额超出可计算范围，请降低输入数值']};
 return {errors:[],hours,billedHours,months,undiscounted:round(undiscounted),discount:round(undiscounted-compute),compute:round(compute),billableStorage:round(billableStorage),storage:round(storage),egress:round(egress),additional:round(additional),fixed:round(fixed),promoCredit:round(Math.min(n.promoCredit,compute+storage+egress+additional+fixed)),subtotal:round(subtotal),tax:round(tax),total:round(total),daily:round(total/n.days),balance:budget===null?null:round(budget-total)};
}
