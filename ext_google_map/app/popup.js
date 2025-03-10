let extract = document.getElementById('extarct')


extract.addEventListener('click' , ()=>{
    console.log('hey');
    chrome.runtime.sendMessage({'state' : 'workNow'})
})
let data = []

function findContactUsUrl(doc) {
    // Get all <a> tags on the page
    const links = doc.querySelectorAll('a');

    // Keywords to look for in link text or URL
    const contactKeywords = ['contact', 'contact-us', 'contactus', 'contact-us', 'get-in-touch', 'reach-us'];

    // Iterate through all links
    for (const link of links) {
        const linkText = link.textContent.toLowerCase();
        const linkHref = link.href.toLowerCase();

        // Check if the link text or URL contains any of the keywords
        if (contactKeywords.some(keyword => linkText.includes(keyword) || linkHref.includes(keyword))) {
            return link.href; // Return the first matching URL
        }
    }

    return null; // No matching link found
}
function extractURLs(doc , name) {
    const links = doc.querySelectorAll('a');
    const facebookUrls = Array.from(links)
      .map(link => link.href)
      .filter(href => href.includes(name));
    console.log(facebookUrls , links);
    
    return facebookUrls;
  }


async function checkIconAndGetUrl(doc , class_icon) {
    try {
        // Fetch the website content

        // Find the icon with the class 'fab fa-facebook'
        const icon = doc.querySelector(`[class="${class_icon}"]`);
        if (!icon) {
            console.log('Icon not found on the website.');
            return null;
        }

        // Get the parent element of the icon
        const parentElement = icon.parentElement;
        if (parentElement && parentElement.tagName === 'A') {
            // Extract the URL from the parent <a> tag
            const url = parentElement.href;
            console.log('URL found:', url);
            return url;
        } else {
            console.log('Parent element is not a link (<a> tag).');
            return null;
        }
    } catch (error) {
        console.error('Error:', error);
        return null;
    }
}



chrome.runtime.onMessage.addListener(function(message, sender, sendResponse) {
    if(message.state == 'newData'){
        data.push({
            'title' : message.name,
            'img' : message.img,
            'phone' : message.phone,
            'address' : message.address
        })
        console.log(data);
        
    }else if(message.state == 'showNew'){
        data = message.data
        data.forEach(async (element) => {
            try {
                if(element.website != undefined){
                    let resp = await fetch(element.website, {
                        method: 'GET',
                        headers: {
                            'Content-Type': 'text/plain',
                        },
                        });
                    const text = await resp.text();
                    
                    const parser = new DOMParser();
                    const doc = parser.parseFromString(text, 'text/html');
                    
                    element.fb_url = extractURLs(doc , 'facebook')
                    element.inst_url = extractURLs(doc , "instagram")
                    element.linkedin_url = extractURLs(doc , 'linkedin')
                    // element.contactus_url = findContactUsUrl(doc)
    
                }
            } catch (error) {
                
            }

            try{
                if(element.phone == undefined){
                    await fetch(element.url)
                    .then(response => response.text())
                    .then(data => {
                      let parts = data.split('tel:');
                      if (parts.length > 1) {
                        let x = parts[1].split('\\')[0];
                        element.phone = x
                        console.log(x);
                      } else {
                        console.log('Phone number not found');
                      }
                    })
                    .catch(error => console.error('Error fetching data:', error));
                }
            }catch(error){

            }
            if(data.indexOf(element) == data.length - 1){
                populateTable(data)
            }
            console.log(data);
        });

    }
})  
function htmlToCSV(html, filename) {
    var data = [];
    var rows = document.querySelectorAll("table tr");

    for (var i = 0; i < rows.length; i++) {
        var row = [], cols = rows[i].querySelectorAll("td, th");

        for (var j = 0; j < cols.length; j++) {
            var text = cols[j].innerText;
            text = text.replace(/"/g, '&quot;'); 
            row.push(text);
        }
        data.push(row.join(","));
    }
    downloadCSVFile(data.join("\n"), filename);
}
function downloadCSVFile(csv, filename) {
    var csv_file, download_link;

    csv_file = new Blob(["\ufeff" + csv], {type: "text/csv;charset=utf-8"});

    download_link = document.createElement("a");

    download_link.download = filename;

    download_link.href = window.URL.createObjectURL(csv_file);

    download_link.style.display = "none";

    document.body.appendChild(download_link);

    download_link.click();
}

let downal = document.getElementById('downalod')
downal.addEventListener('click' , ()=>{
    htmlToCSV()
})


function createCell(value) {
    const cell = document.createElement('td');
    cell.textContent = value || 'null'; // Show 'null' if value is empty or undefined
    return cell;
}

function createLinkCell(urls) {
    const cell = document.createElement('td');
    if (urls && urls.length > 0) {
        urls.forEach(url => {
            const link = document.createElement('a');
            link.href = url;
            link.textContent = url;
            link.target = "_blank";
            cell.appendChild(link);
            cell.appendChild(document.createElement('br'));
        });
    } else {
        cell.textContent = 'null';
    }
    return cell;
}

function populateTable(data) {
    const tbody = document.querySelector('#data-table tbody');
    data.forEach(element => {
        const row = document.createElement('tr');

        row.appendChild(createCell(element.title));
        row.appendChild(createCell(element.phone));
        row.appendChild(createCell(element.number_stars));
        row.appendChild(createCell(element.rate));
        row.appendChild(createCell(element.lat));
        row.appendChild(createCell(element.lon));
        row.appendChild(createCell(element.website));
        row.appendChild(createLinkCell(element.fb_url));
        row.appendChild(createLinkCell(element.inst_url));
        row.appendChild(createLinkCell(element.linkedin_url));
    
        tbody.appendChild(row);
    });

}
