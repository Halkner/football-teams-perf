// Units: decimal KB, GB, seconds. Two SSR pages per visit, no shared HTML cache.
const builds=Number(process.env.BUILDS??30)
for(const visits of [1000,10000,50000,5000]){
  for(const cold of [true,false]){
    const ssr=visits*2
    console.log({visits,cold,cdn:visits*(cold?40:4),egressGB:visits*(cold?600:100)/1e6,
      originGB:ssr*50/1e6,images:visits*(cold?6:0),ssr,
      cpuHours:ssr*.04/3600,memoryGBHours:ssr*.5*2/3600,
      builds,buildMinutes:builds*2,awsCpuHours:(ssr*.04+builds*120*2)/3600,
      awsGBHours:(ssr*.5*2+builds*120*8)/3600,
      dbCalls:ssr,supabaseGB:ssr*20/1e6})
  }
}
