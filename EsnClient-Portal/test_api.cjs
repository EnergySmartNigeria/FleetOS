const http = require('http');

http.get('http://localhost:3000/api/v1/client/dashboard?companyId=1', (res) => {
  let data = '';
  res.on('data', (chunk) => { data += chunk; });
  res.on('end', () => {
    try {
      console.log(JSON.parse(data).topVehiclesByFuelUsage);
    } catch(e) {
      console.log('Error parsing JSON or other error:', data.slice(0, 500));
    }
  });
}).on('error', (err) => {
  console.error(err.message);
});
